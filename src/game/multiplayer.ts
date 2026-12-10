import { pickRandomMapId } from './maps';
import { GLOBAL_MQTT_BROKERS, MqttWssSession } from './mqttRelay';
import { CharacterId, RoomSnapshot, WeaponId } from './types';

export type TransportMode = 'idle' | 'connecting' | 'relay' | 'ws' | 'http' | 'error';

export type MultiplayerEvent =
  | { type: 'connected'; transport: 'relay' | 'ws' | 'http' }
  | { type: 'disconnected' }
  | { type: 'transport:status'; status: TransportMode; endpoint: string }
  | { type: 'room:joined'; slot: 'P1' | 'P2'; room: RoomSnapshot }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'match:started'; room: RoomSnapshot }
  | { type: 'weapon:switched'; slot: 'P1' | 'P2'; weaponId: WeaponId }
  | { type: 'step:moved'; slot: 'P1' | 'P2'; dir: -1 | 1 }
  | { type: 'aim:synced'; slot: 'P1' | 'P2'; angleDeg: number; powerPct: number; pulling: boolean }
  | {
      type: 'shot:fired';
      turnSeq: number;
      owner: 'P1' | 'P2';
      angleDeg: number;
      powerPct: number;
      weaponId: WeaponId;
      nextTurn: 'P1' | 'P2';
      nextRound: number;
      nextWind: number;
    };

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

function rollWind(): number {
  const w = (Math.random() * 2 - 1) * 3.8;
  return Number(w.toFixed(1));
}

function getClientId(): string {
  const key = 'high_dragon_client_id_v1';
  try {
    let existing = sessionStorage.getItem(key);
    if (!existing) {
      existing = 'cli_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return 'cli_' + Math.random().toString(36).slice(2, 10);
  }
}

function isCapacitorRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '')
  );
}

function cloneRoom(room: RoomSnapshot): RoomSnapshot {
  return {
    ...room,
    p1: { ...room.p1 },
    p2: room.p2 ? { ...room.p2 } : null,
  };
}

class MultiplayerClient {
  // Global code-only MQTT/WSS relay state
  private mqttSession: MqttWssSession | null = null;
  private relayHostRoom: RoomSnapshot | null = null;
  private relayP2ClientId: string | null = null;
  private relayP2LastSeen = 0;
  private relayHeartbeatTimer: number | null = null;
  private lastAimSentMs = 0;
  private activeOpSeq = 0;

  // Same-origin WS + HTTP fallback (for local/offline browser environments)
  private ws: WebSocket | null = null;
  private queue: Record<string, unknown>[] = [];
  private pingTimer: number | null = null;
  private pollTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private wsConnectTimeout: number | null = null;
  private eventSeq = 0;
  private manualLeave = false;

  private listeners = new Set<(ev: MultiplayerEvent) => void>();
  private transport: TransportMode = 'idle';

  public clientId = getClientId();
  public currentRoom: RoomSnapshot | null = null;
  public mySlot: 'P1' | 'P2' | null = null;

  public getTransportMode(): TransportMode {
    return this.transport;
  }

  private setTransport(status: TransportMode, endpoint = ''): void {
    this.transport = status;
    this.emit({ type: 'transport:status', status, endpoint });
  }

  public subscribe(fn: (ev: MultiplayerEvent) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(ev: MultiplayerEvent): void {
    for (const fn of this.listeners) fn(ev);
  }

  private handleIncomingEvent(data: MultiplayerEvent): void {
    if (data.type === 'room:joined') {
      this.mySlot = data.slot;
      this.currentRoom = data.room;
    } else if (data.type === 'room:state' || data.type === 'match:started') {
      this.currentRoom = data.room;
    }
    this.emit(data);
  }

  private resetAllTransports(): void {
    this.manualLeave = true;
    this.clearTimers();
    this.stopPolling();
    this.queue = [];

    if (this.relayHeartbeatTimer !== null) {
      window.clearInterval(this.relayHeartbeatTimer);
      this.relayHeartbeatTimer = null;
    }
    if (this.mqttSession) {
      this.mqttSession.close();
      this.mqttSession = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.relayHostRoom = null;
    this.relayP2ClientId = null;
    this.currentRoom = null;
    this.mySlot = null;
  }

  // =========================================================================
  // Global Code-Only Mabar Relay (works across APK & Web with ONLY 5-char code)
  // =========================================================================

  private roomTopicC2H(code: string): string {
    return `highdragon/mabar/v3/${code}/c2h`;
  }

  private roomTopicH2C(code: string): string {
    return `highdragon/mabar/v3/${code}/h2c`;
  }

  private broadcastFromHost(payload: Record<string, unknown>): void {
    if (!this.relayHostRoom || !this.mqttSession) return;
    this.mqttSession.publish(this.roomTopicH2C(this.relayHostRoom.code), payload);
  }

  private handleHostIncomingMessage(rawPayload: string): void {
    if (!this.relayHostRoom) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawPayload) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');
    const senderId = String(msg.clientId || '');
    const room = this.relayHostRoom;

    if (type === 'relay:pong') {
      if (this.relayP2ClientId && senderId === this.relayP2ClientId) {
        this.relayP2LastSeen = Date.now();
        if (room.p2 && !room.p2.connected) {
          room.p2.connected = true;
          const snap = cloneRoom(room);
          this.broadcastFromHost({ type: 'room:state', room: snap });
          this.handleIncomingEvent({ type: 'room:state', room: snap });
        }
      }
      return;
    }

    if (type === 'room:join') {
      if (this.relayP2ClientId && this.relayP2ClientId !== senderId && room.p2 && room.p2.connected) {
        this.broadcastFromHost({
          type: 'room:error',
          targetClientId: senderId,
          message: `Room ${room.code} sudah penuh (2/2 pemain).`,
        });
        return;
      }

      this.relayP2ClientId = senderId;
      this.relayP2LastSeen = Date.now();
      room.p2 = {
        slot: 'P2',
        name: String(msg.name || 'Player 2').slice(0, 20),
        charId: (String(msg.charId || 'ironclad') as CharacterId),
        weaponId: (String(msg.weaponId || 'plasma_grenade') as WeaponId),
        ready: true,
        connected: true,
      };

      const snap = cloneRoom(room);
      this.broadcastFromHost({
        type: 'room:joined',
        targetClientId: senderId,
        slot: 'P2',
        room: snap,
      });
      this.broadcastFromHost({ type: 'room:state', room: snap });
      this.handleIncomingEvent({ type: 'room:state', room: snap });
      return;
    }

    // All subsequent P2 actions must come from the joined P2 client
    if (!room.p2 || senderId !== this.relayP2ClientId) return;
    this.relayP2LastSeen = Date.now();
    room.p2.connected = true;

    if (type === 'player:update') {
      if (msg.charId) room.p2.charId = String(msg.charId) as CharacterId;
      if (msg.weaponId) room.p2.weaponId = String(msg.weaponId) as WeaponId;
      if (msg.name) room.p2.name = String(msg.name).slice(0, 20);
      const snap = cloneRoom(room);
      this.broadcastFromHost({ type: 'room:state', room: snap });
      this.handleIncomingEvent({ type: 'room:state', room: snap });
      return;
    }

    if (type === 'match:rematch') {
      room.status = 'PLAYING';
      room.turn = 'P1';
      room.round = 1;
      room.wind = rollWind();
      room.mapId = pickRandomMapId();
      room.turnSeq = 0;
      const snap = cloneRoom(room);
      const ev = { type: 'match:started', room: snap } as const;
      this.broadcastFromHost(ev);
      this.handleIncomingEvent(ev);
      return;
    }

    if (type === 'weapon:switch' && room.status === 'PLAYING' && room.turn === 'P2') {
      const weaponId = String(msg.weaponId || room.p2.weaponId) as WeaponId;
      room.p2.weaponId = weaponId;
      const ev = { type: 'weapon:switched', slot: 'P2', weaponId } as const;
      this.broadcastFromHost(ev);
      this.handleIncomingEvent(ev);
      return;
    }

    if (type === 'step:move' && room.status === 'PLAYING' && room.turn === 'P2') {
      const dir: -1 | 1 = Number(msg.dir) < 0 ? -1 : 1;
      const ev = { type: 'step:moved', slot: 'P2', dir } as const;
      this.broadcastFromHost(ev);
      this.handleIncomingEvent(ev);
      return;
    }

    if (type === 'aim:sync' && room.status === 'PLAYING' && room.turn === 'P2') {
      const ev = {
        type: 'aim:synced',
        slot: 'P2',
        angleDeg: Number(msg.angleDeg || 34),
        powerPct: Number(msg.powerPct || 68),
        pulling: Boolean(msg.pulling),
      } as const;
      this.broadcastFromHost(ev);
      this.handleIncomingEvent(ev);
      return;
    }

    if (type === 'shot:fire' && room.status === 'PLAYING' && room.turn === 'P2') {
      const angleDeg = Math.max(4, Math.min(82, Number(msg.angleDeg || 35)));
      const powerPct = Math.max(15, Math.min(100, Number(msg.powerPct || 65)));
      const weaponId = String(msg.weaponId || room.p2.weaponId) as WeaponId;
      room.p2.weaponId = weaponId;

      const nextTurn: 'P1' | 'P2' = 'P1';
      const nextRound = room.round + 1;
      const nextWind = rollWind();

      room.turnSeq += 1;
      room.turn = nextTurn;
      room.round = nextRound;
      room.wind = nextWind;

      const ev = {
        type: 'shot:fired',
        turnSeq: room.turnSeq,
        owner: 'P2',
        angleDeg,
        powerPct,
        weaponId,
        nextTurn,
        nextRound,
        nextWind,
      } as const;
      this.broadcastFromHost(ev);
      this.handleIncomingEvent(ev);
      return;
    }

    if (type === 'match:ended') {
      room.status = 'LOBBY';
      const snap = cloneRoom(room);
      this.broadcastFromHost({ type: 'room:state', room: snap });
      this.handleIncomingEvent({ type: 'room:state', room: snap });
      return;
    }

    if (type === 'room:leave') {
      this.relayP2ClientId = null;
      room.p2 = null;
      room.status = 'LOBBY';
      const snap = cloneRoom(room);
      this.broadcastFromHost({ type: 'room:state', room: snap });
      this.handleIncomingEvent({ type: 'room:state', room: snap });
    }
  }

  private handleGuestIncomingMessage(rawPayload: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawPayload) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');
    if (type === 'relay:ping') {
      if (this.currentRoom && this.mqttSession) {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'relay:pong',
          clientId: this.clientId,
        });
      }
      return;
    }

    if (msg.targetClientId && String(msg.targetClientId) !== this.clientId) {
      return;
    }

    if (type === 'room:closed') {
      this.emit({ type: 'room:error', message: String(msg.message || 'Host menutup room.') });
      this.emit({ type: 'disconnected' });
      return;
    }

    this.handleIncomingEvent(msg as unknown as MultiplayerEvent);
  }

  public async createRoom(name: string, charId: CharacterId, weaponId: WeaponId): Promise<void> {
    this.resetAllTransports();
    this.manualLeave = false;
    const opSeq = ++this.activeOpSeq;
    const code = generateRoomCode();
    this.setTransport('connecting');

    for (const brokerUrl of GLOBAL_MQTT_BROKERS) {
      if (opSeq !== this.activeOpSeq || this.manualLeave) return;
      const session = new MqttWssSession({
        brokerUrl,
        clientId: this.clientId,
        subscribeTopic: this.roomTopicC2H(code),
        timeoutMs: 3600,
        onMessage: (_topic, payload) => this.handleHostIncomingMessage(payload),
        onClose: () => {
          if (this.mqttSession === session && !this.manualLeave && this.currentRoom) {
            this.emit({ type: 'disconnected' });
          }
        },
      });

      try {
        await session.connectAndSubscribe();
        if (opSeq !== this.activeOpSeq || this.manualLeave) {
          session.close();
          return;
        }

        this.mqttSession = session;
        this.relayHostRoom = {
          code,
          status: 'LOBBY',
          turn: 'P1',
          round: 1,
          wind: rollWind(),
          mapId: pickRandomMapId(),
          turnSeq: 0,
          p1: {
            slot: 'P1',
            name: name.slice(0, 20),
            charId,
            weaponId,
            ready: true,
            connected: true,
          },
          p2: null,
        };

        this.relayHeartbeatTimer = window.setInterval(() => {
          if (!this.relayHostRoom || !this.mqttSession) return;
          this.broadcastFromHost({ type: 'relay:ping', ts: Date.now() });
          if (
            this.relayHostRoom.p2 &&
            this.relayHostRoom.p2.connected &&
            Date.now() - this.relayP2LastSeen > 18_000
          ) {
            this.relayHostRoom.p2.connected = false;
            const snap = cloneRoom(this.relayHostRoom);
            this.broadcastFromHost({ type: 'room:state', room: snap });
            this.handleIncomingEvent({ type: 'room:state', room: snap });
          }
        }, 5000);

        this.setTransport('relay', brokerUrl);
        this.emit({ type: 'connected', transport: 'relay' });
        this.handleIncomingEvent({
          type: 'room:joined',
          slot: 'P1',
          room: cloneRoom(this.relayHostRoom),
        });
        return;
      } catch {
        session.close();
      }
    }

    // Last-resort same-origin fallback (for local/offline server environments)
    if (!isCapacitorRuntime()) {
      this.sendLegacy({ type: 'room:create', clientId: this.clientId, name, charId, weaponId });
      return;
    }

    this.setTransport('error');
    this.emit({
      type: 'room:error',
      message: 'Gagal terhubung ke server Mabar. Pastikan HP/PC terhubung ke internet.',
    });
  }

  public async joinRoom(
    rawCode: string,
    name: string,
    charId: CharacterId,
    weaponId: WeaponId
  ): Promise<void> {
    const code = rawCode.trim().toUpperCase();
    if (code.length < 4) {
      this.emit({ type: 'room:error', message: 'Masukkan kode room yang valid (contoh: K7X2P).' });
      return;
    }

    this.resetAllTransports();
    this.manualLeave = false;
    const opSeq = ++this.activeOpSeq;
    this.setTransport('connecting');

    let anyBrokerConnected = false;

    for (const brokerUrl of GLOBAL_MQTT_BROKERS) {
      if (opSeq !== this.activeOpSeq || this.manualLeave) return;

      let gotHostReply = false;
      let resolvedEarly = false;

      const joinedPromise = new Promise<'joined' | 'error' | 'timeout'>((resolve) => {
        let retryTimer: number | null = null;
        let waitTimer: number | null = null;

        const finish = (outcome: 'joined' | 'error' | 'timeout') => {
          if (resolvedEarly) return;
          resolvedEarly = true;
          if (retryTimer !== null) window.clearTimeout(retryTimer);
          if (waitTimer !== null) window.clearTimeout(waitTimer);
          resolve(outcome);
        };

        const session = new MqttWssSession({
          brokerUrl,
          clientId: this.clientId,
          subscribeTopic: this.roomTopicH2C(code),
          timeoutMs: 3600,
          onMessage: (_topic, payload) => {
            try {
              const parsed = JSON.parse(payload) as Record<string, unknown>;
              if (parsed.targetClientId && String(parsed.targetClientId) !== this.clientId) return;
              if (parsed.type === 'room:joined') {
                gotHostReply = true;
                this.mqttSession = session;
                this.setTransport('relay', brokerUrl);
                this.emit({ type: 'connected', transport: 'relay' });
                this.handleIncomingEvent(parsed as unknown as MultiplayerEvent);
                finish('joined');
                return;
              }
              if (parsed.type === 'room:error' && !gotHostReply) {
                gotHostReply = true;
                this.emit({
                  type: 'room:error',
                  message: String(parsed.message || `Gagal bergabung ke room ${code}.`),
                });
                session.close();
                finish('error');
                return;
              }
              this.handleGuestIncomingMessage(payload);
            } catch {
              // Ignore malformed message
            }
          },
          onClose: () => {
            if (this.mqttSession === session && !this.manualLeave && this.currentRoom) {
              this.emit({ type: 'disconnected' });
            }
            if (!gotHostReply) {
              finish('timeout');
            }
          },
        });

        session
          .connectAndSubscribe()
          .then(() => {
            if (opSeq !== this.activeOpSeq || this.manualLeave) {
              session.close();
              finish('error');
              return;
            }
            anyBrokerConnected = true;
            const joinPayload = {
              type: 'room:join',
              code,
              clientId: this.clientId,
              name: name.slice(0, 20),
              charId,
              weaponId,
            };
            session.publish(this.roomTopicC2H(code), joinPayload);
            retryTimer = window.setTimeout(() => {
              if (!gotHostReply && session.isOpen()) {
                session.publish(this.roomTopicC2H(code), joinPayload);
              }
            }, 950);
            waitTimer = window.setTimeout(() => {
              if (!gotHostReply) {
                session.close();
                finish('timeout');
              }
            }, 2600);
          })
          .catch(() => {
            session.close();
            finish('timeout');
          });
      });

      const result = await joinedPromise;
      if (result === 'joined' || result === 'error') {
        return;
      }
      // If first broker connected cleanly and still no host replied, no need to keep trying
      // unless P1 fell back to a secondary broker — try at most one secondary broker quickly.
    }

    if (!anyBrokerConnected && !isCapacitorRuntime()) {
      this.sendLegacy({
        type: 'room:join',
        code,
        clientId: this.clientId,
        name,
        charId,
        weaponId,
      });
      return;
    }

    this.setTransport('error');
    this.emit({
      type: 'room:error',
      message: anyBrokerConnected
        ? `Room ${code} tidak ditemukan atau Host sedang offline.`
        : 'Gagal terhubung ke server Mabar. Cek koneksi internet kamu.',
    });
  }

  public updatePlayer(charId: CharacterId, weaponId: WeaponId, name?: string): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom) {
        this.relayHostRoom.p1.charId = charId;
        this.relayHostRoom.p1.weaponId = weaponId;
        if (name) this.relayHostRoom.p1.name = name.slice(0, 20);
        const snap = cloneRoom(this.relayHostRoom);
        this.broadcastFromHost({ type: 'room:state', room: snap });
        this.handleIncomingEvent({ type: 'room:state', room: snap });
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'player:update',
          clientId: this.clientId,
          charId,
          weaponId,
          name,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'player:update', charId, weaponId, name });
  }

  public startMatch(): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.p2) {
        this.relayHostRoom.status = 'PLAYING';
        this.relayHostRoom.turn = 'P1';
        this.relayHostRoom.round = 1;
        this.relayHostRoom.wind = rollWind();
        this.relayHostRoom.mapId = pickRandomMapId();
        this.relayHostRoom.turnSeq = 0;
        const snap = cloneRoom(this.relayHostRoom);
        const ev = { type: 'match:started', room: snap } as const;
        this.broadcastFromHost(ev);
        this.handleIncomingEvent(ev);
      }
      return;
    }

    this.sendLegacy({ type: 'match:start' });
  }

  public requestRematch(): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.p2) {
        this.startMatch();
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'match:rematch',
          clientId: this.clientId,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'match:rematch' });
  }

  public endMatch(): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom) {
        this.relayHostRoom.status = 'LOBBY';
        const snap = cloneRoom(this.relayHostRoom);
        this.broadcastFromHost({ type: 'room:state', room: snap });
        this.handleIncomingEvent({ type: 'room:state', room: snap });
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'match:ended',
          clientId: this.clientId,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'match:ended' });
  }

  public switchWeapon(weaponId: WeaponId): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.turn === 'P1') {
        this.relayHostRoom.p1.weaponId = weaponId;
        const ev = { type: 'weapon:switched', slot: 'P1', weaponId } as const;
        this.broadcastFromHost(ev);
        this.handleIncomingEvent(ev);
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'weapon:switch',
          clientId: this.clientId,
          weaponId,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'weapon:switch', weaponId });
  }

  public stepMove(dir: -1 | 1): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.turn === 'P1') {
        const ev = { type: 'step:moved', slot: 'P1', dir } as const;
        this.broadcastFromHost(ev);
        this.handleIncomingEvent(ev);
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'step:move',
          clientId: this.clientId,
          dir,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'step:move', dir });
  }

  public syncAim(angleDeg: number, powerPct: number, pulling: boolean): void {
    if (!this.currentRoom) return;

    const now = Date.now();
    if (pulling && now - this.lastAimSentMs < 75) return;
    this.lastAimSentMs = now;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.turn === 'P1') {
        this.broadcastFromHost({
          type: 'aim:synced',
          slot: 'P1',
          angleDeg,
          powerPct,
          pulling,
        });
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'aim:sync',
          clientId: this.clientId,
          angleDeg,
          powerPct,
          pulling,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'aim:sync', angleDeg, powerPct, pulling });
  }

  public fireShot(angleDeg: number, powerPct: number, weaponId: WeaponId): void {
    if (!this.currentRoom) return;

    if (this.transport === 'relay' && this.mqttSession) {
      if (this.mySlot === 'P1' && this.relayHostRoom && this.relayHostRoom.turn === 'P1') {
        const clampedAngle = Math.max(4, Math.min(82, angleDeg));
        const clampedPower = Math.max(15, Math.min(100, powerPct));
        this.relayHostRoom.p1.weaponId = weaponId;

        const nextTurn: 'P1' | 'P2' = 'P2';
        const nextRound = this.relayHostRoom.round;
        const nextWind = this.relayHostRoom.wind;

        this.relayHostRoom.turnSeq += 1;
        this.relayHostRoom.turn = nextTurn;
        this.relayHostRoom.round = nextRound;
        this.relayHostRoom.wind = nextWind;

        const ev = {
          type: 'shot:fired',
          turnSeq: this.relayHostRoom.turnSeq,
          owner: 'P1',
          angleDeg: clampedAngle,
          powerPct: clampedPower,
          weaponId,
          nextTurn,
          nextRound,
          nextWind,
        } as const;
        this.broadcastFromHost(ev);
        this.handleIncomingEvent(ev);
      } else if (this.mySlot === 'P2') {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'shot:fire',
          clientId: this.clientId,
          angleDeg,
          powerPct,
          weaponId,
        });
      }
      return;
    }

    this.sendLegacy({ type: 'shot:fire', angleDeg, powerPct, weaponId });
  }

  public leaveRoom(): void {
    if (this.transport === 'relay' && this.mqttSession && this.currentRoom) {
      if (this.mySlot === 'P1') {
        this.broadcastFromHost({
          type: 'room:closed',
          message: 'Host telah meninggalkan room Mabar.',
        });
      } else {
        this.mqttSession.publish(this.roomTopicC2H(this.currentRoom.code), {
          type: 'room:leave',
          clientId: this.clientId,
        });
      }
    } else if (this.currentRoom) {
      if (this.transport === 'http') {
        void this.httpAction({ type: 'room:leave' });
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'room:leave' }));
      }
    }

    this.activeOpSeq++;
    this.resetAllTransports();
    this.setTransport('idle');
  }

  // =========================================================================
  // Local Same-Origin Express Fallback (/ws + /api/mabar/*)
  // =========================================================================

  private getSameOriginHttpUrl(): string {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }

  private getSameOriginWsUrl(): string {
    if (typeof window === 'undefined') return '';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private clearTimers(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.wsConnectTimeout !== null) {
      window.clearTimeout(this.wsConnectTimeout);
      this.wsConnectTimeout = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private startPolling(): void {
    this.stopPolling();
    this.setTransport('http');
    this.emit({ type: 'connected', transport: 'http' });

    this.pollTimer = window.setInterval(async () => {
      if (!this.currentRoom || this.transport !== 'http') {
        if (!this.currentRoom) this.stopPolling();
        return;
      }
      try {
        const url = `${this.getSameOriginHttpUrl()}/api/mabar/poll?code=${encodeURIComponent(
          this.currentRoom.code
        )}&clientId=${encodeURIComponent(this.clientId)}&since=${this.eventSeq}`;
        const res = await fetch(url);
        if (!res.ok) {
          if (res.status === 404) {
            this.emit({ type: 'room:error', message: 'Room sudah ditutup oleh server.' });
            this.stopPolling();
          }
          return;
        }
        const data = (await res.json()) as {
          room?: RoomSnapshot;
          eventSeq?: number;
          events?: MultiplayerEvent[];
        };
        if (typeof data.eventSeq === 'number') this.eventSeq = data.eventSeq;
        if (data.events && data.events.length > 0) {
          for (const ev of data.events) this.handleIncomingEvent(ev);
        } else if (data.room && JSON.stringify(this.currentRoom) !== JSON.stringify(data.room)) {
          this.handleIncomingEvent({ type: 'room:state', room: data.room });
        }
      } catch {
        // Transient network hiccup
      }
    }, 350);
  }

  private async fallbackQueueToHttp(): Promise<void> {
    const pending = [...this.queue];
    this.queue = [];
    for (const payload of pending) {
      const type = String(payload.type || '');
      if (type === 'room:create') {
        await this.httpCreateRoom(
          String(payload.name || 'Commander'),
          payload.charId as CharacterId,
          payload.weaponId as WeaponId
        );
      } else if (type === 'room:join') {
        await this.httpJoinRoom(
          String(payload.code || ''),
          String(payload.name || 'Challenger'),
          payload.charId as CharacterId,
          payload.weaponId as WeaponId
        );
      } else {
        await this.httpAction(payload);
      }
    }
  }

  private async httpCreateRoom(
    name: string,
    charId: CharacterId,
    weaponId: WeaponId
  ): Promise<void> {
    try {
      const res = await fetch(`${this.getSameOriginHttpUrl()}/api/mabar/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: this.clientId, name, charId, weaponId }),
      });
      const data = (await res.json()) as MultiplayerEvent & { eventSeq?: number };
      if (!res.ok) {
        this.setTransport('error');
        this.emit({ type: 'room:error', message: 'Gagal membuat room Mabar.' });
        return;
      }
      if (typeof data.eventSeq === 'number') this.eventSeq = data.eventSeq;
      this.handleIncomingEvent(data);
      this.startPolling();
    } catch {
      this.setTransport('error');
      this.emit({
        type: 'room:error',
        message: 'Tidak dapat terhubung ke server Mabar. Cek koneksi internet kamu.',
      });
    }
  }

  private async httpJoinRoom(
    code: string,
    name: string,
    charId: CharacterId,
    weaponId: WeaponId
  ): Promise<void> {
    try {
      const res = await fetch(`${this.getSameOriginHttpUrl()}/api/mabar/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          clientId: this.clientId,
          name,
          charId,
          weaponId,
        }),
      });
      const data = (await res.json()) as MultiplayerEvent & { eventSeq?: number; message?: string };
      if (!res.ok) {
        this.setTransport('error');
        this.emit({
          type: 'room:error',
          message: data.message || `Room ${code} tidak ditemukan.`,
        });
        return;
      }
      if (typeof data.eventSeq === 'number') this.eventSeq = data.eventSeq;
      this.handleIncomingEvent(data);
      this.startPolling();
    } catch {
      this.setTransport('error');
      this.emit({
        type: 'room:error',
        message: 'Tidak dapat terhubung ke server Mabar. Cek koneksi internet kamu.',
      });
    }
  }

  private async httpAction(payload: Record<string, unknown>): Promise<void> {
    if (!this.currentRoom) return;
    try {
      const res = await fetch(`${this.getSameOriginHttpUrl()}/api/mabar/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          code: this.currentRoom.code,
          clientId: this.clientId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { room?: RoomSnapshot };
      if (data.room && payload.type === 'player:update') {
        this.handleIncomingEvent({ type: 'room:state', room: data.room });
      }
    } catch {
      // Ignore transient action errors
    }
  }

  private connectLegacyWs(): void {
    if (this.transport === 'http' && this.currentRoom) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manualLeave = false;
    this.clearTimers();
    this.setTransport('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getSameOriginWsUrl());
    } catch {
      void this.fallbackQueueToHttp();
      return;
    }
    this.ws = ws;

    this.wsConnectTimeout = window.setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        try {
          ws.close();
        } catch {
          // Ignore
        }
        this.ws = null;
        void this.fallbackQueueToHttp();
      }
    }, 2500);

    ws.onopen = () => {
      if (this.wsConnectTimeout !== null) {
        window.clearTimeout(this.wsConnectTimeout);
        this.wsConnectTimeout = null;
      }
      this.stopPolling();
      this.setTransport('ws');
      this.emit({ type: 'connected', transport: 'ws' });
      while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const payload = this.queue.shift();
        if (payload) ws.send(JSON.stringify(payload));
      }
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
      }, 15_000);
    };

    ws.onmessage = (event) => {
      try {
        const raw = JSON.parse(String(event.data)) as { type?: string };
        if (raw.type === 'pong') return;
        this.handleIncomingEvent(raw as MultiplayerEvent);
      } catch {
        // Ignore
      }
    };

    ws.onerror = () => {
      if (this.ws === ws) this.ws = null;
      if (this.queue.length > 0) void this.fallbackQueueToHttp();
    };

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      if (!this.manualLeave && this.queue.length > 0) {
        void this.fallbackQueueToHttp();
      }
    };
  }

  private sendLegacy(payload: Record<string, unknown>): void {
    if (this.transport === 'http' && this.currentRoom) {
      void this.httpAction(payload);
      return;
    }
    this.connectLegacyWs();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.queue.push(payload);
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
