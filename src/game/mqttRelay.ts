// Lightweight, zero-dependency MQTT 3.1.1 over WebSocket (WSS) client
// Enables cross-device Mabar (APK <-> APK, APK <-> Browser, Browser <-> Browser) using ONLY a 5-letter room code.

export const GLOBAL_MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
] as const;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function encodeVarInt(value: number): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  let len = value;
  do {
    let digit = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) digit |= 0x80;
    bytes.push(digit);
  } while (len > 0);
  return new Uint8Array(bytes);
}

function encodeMqttString(str: string): Uint8Array<ArrayBuffer> {
  const utf8 = encoder.encode(str);
  return concatBytes(new Uint8Array([(utf8.length >> 8) & 0xff, utf8.length & 0xff]), utf8);
}

function buildConnectPacket(clientId: string): Uint8Array<ArrayBuffer> {
  const safeId = clientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 22) || 'hd_player';
  const variableHeader = concatBytes(
    encodeMqttString('MQTT'),
    new Uint8Array([4, 0x02, 0, 30]) // v3.1.1, cleanSession=1, keepAlive=30s
  );
  const payload = encodeMqttString(safeId);
  const remLen = encodeVarInt(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x10]), remLen, variableHeader, payload);
}

function buildSubscribePacket(packetId: number, topic: string): Uint8Array<ArrayBuffer> {
  const variableHeader = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const payload = concatBytes(encodeMqttString(topic), new Uint8Array([0]));
  const remLen = encodeVarInt(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x82]), remLen, variableHeader, payload);
}

function buildPublishPacket(topic: string, message: string): Uint8Array<ArrayBuffer> {
  const variableHeader = encodeMqttString(topic);
  const payload = encoder.encode(message);
  const remLen = encodeVarInt(variableHeader.length + payload.length);
  return concatBytes(new Uint8Array([0x30]), remLen, variableHeader, payload);
}

interface ParsedPacket {
  type: number;
  flags: number;
  body: Uint8Array;
}

function parseMqttPackets(buffer: Uint8Array<ArrayBuffer>): {
  packets: ParsedPacket[];
  rest: Uint8Array<ArrayBuffer>;
} {
  const packets: ParsedPacket[] = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const header = buffer[offset];
    const type = (header >> 4) & 0x0f;
    const flags = header & 0x0f;

    let multiplier = 1;
    let remLen = 0;
    let idx = offset + 1;
    let headerComplete = false;

    while (idx < buffer.length) {
      const encodedByte = buffer[idx++];
      remLen += (encodedByte & 0x7f) * multiplier;
      if ((encodedByte & 0x80) === 0) {
        headerComplete = true;
        break;
      }
      multiplier *= 128;
      if (multiplier > 128 * 128 * 128) break;
    }

    if (!headerComplete || idx + remLen > buffer.length) {
      break;
    }

    packets.push({
      type,
      flags,
      body: buffer.slice(idx, idx + remLen),
    });
    offset = idx + remLen;
  }

  return { packets, rest: buffer.slice(offset) };
}

function decodePublishBody(body: Uint8Array, flags: number): { topic: string; payload: string } | null {
  if (body.length < 2) return null;
  const qos = (flags >> 1) & 0x03;
  const topicLen = (body[0] << 8) | body[1];
  let pos = 2 + topicLen;
  if (pos > body.length) return null;
  const topic = decoder.decode(body.slice(2, pos));
  if (qos > 0) pos += 2;
  if (pos > body.length) return null;
  const payload = decoder.decode(body.slice(pos));
  return { topic, payload };
}

export interface MqttSessionOptions {
  brokerUrl: string;
  clientId: string;
  subscribeTopic: string;
  timeoutMs?: number;
  onMessage: (topic: string, payload: string) => void;
  onClose?: () => void;
}

export class MqttWssSession {
  private ws: WebSocket | null = null;
  private buffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private pingTimer: number | null = null;
  private nextPacketId = 1;
  private closedManually = false;

  public brokerUrl: string;

  constructor(private readonly options: MqttSessionOptions) {
    this.brokerUrl = options.brokerUrl;
  }

  public connectAndSubscribe(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeoutMs = this.options.timeoutMs ?? 4000;

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.close();
        reject(err);
      };

      const finishResolve = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };

      const timer = window.setTimeout(() => {
        finishReject(new Error(`Timeout connecting to ${this.brokerUrl}`));
      }, timeoutMs);

      let ws: WebSocket;
      try {
        ws = new WebSocket(this.brokerUrl, 'mqtt');
        ws.binaryType = 'arraybuffer';
      } catch (err) {
        finishReject(err instanceof Error ? err : new Error('WebSocket failed'));
        return;
      }

      this.ws = ws;
      const subPacketId = this.nextPacketId++;

      ws.onopen = () => {
        const suffix = Math.random().toString(36).slice(2, 7);
        const mqttId = `hd_${this.options.clientId.slice(-8)}_${suffix}`;
        ws.send(buildConnectPacket(mqttId));
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') return;
        const incoming =
          event.data instanceof ArrayBuffer
            ? new Uint8Array(event.data)
            : new Uint8Array(event.data as ArrayBufferLike);
        this.buffer = concatBytes(this.buffer, incoming);
        const { packets, rest } = parseMqttPackets(this.buffer);
        this.buffer = rest;

        for (const pkt of packets) {
          if (pkt.type === 2) {
            // CONNACK
            const returnCode = pkt.body[1] ?? 1;
            if (returnCode !== 0) {
              finishReject(new Error(`MQTT CONNACK rejected (${returnCode})`));
              return;
            }
            ws.send(buildSubscribePacket(subPacketId, this.options.subscribeTopic));
            this.pingTimer = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
              }
            }, 15_000);
          } else if (pkt.type === 9) {
            // SUBACK
            const ackId = pkt.body.length >= 2 ? (pkt.body[0] << 8) | pkt.body[1] : subPacketId;
            if (ackId === subPacketId) {
              finishResolve();
            }
          } else if (pkt.type === 3) {
            // PUBLISH
            const decoded = decodePublishBody(pkt.body, pkt.flags);
            if (decoded) {
              this.options.onMessage(decoded.topic, decoded.payload);
            }
          }
        }
      };

      ws.onerror = () => {
        finishReject(new Error(`Connection error on ${this.brokerUrl}`));
      };

      ws.onclose = () => {
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!settled) {
          finishReject(new Error(`Connection closed on ${this.brokerUrl}`));
          return;
        }
        if (!this.closedManually) {
          this.options.onClose?.();
        }
      };
    });
  }

  public publish(topic: string, data: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(buildPublishPacket(topic, JSON.stringify(data)));
      return true;
    } catch {
      return false;
    }
  }

  public isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public close(): void {
    this.closedManually = true;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
        }
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}
