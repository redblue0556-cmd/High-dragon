import { CharacterId, RoomSnapshot, WeaponId } from './types';

export type TransportMode = 'idle' | 'connecting' | 'ws' | 'http' | 'error';

export type MultiplayerEvent =
  | { type: 'connected'; transport: 'ws' | 'http' }
  | { type: 'disconnected' }
  | { type: 'transport:status'; status: TransportMode; endpoint: string }
  | { type: 'room:joined'; slot: 'P1' | 'P2'; room: RoomSnapshot }
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'match:started'; room: RoomSnapshot }
  | { type: 'weapon:switched'; slot: 'P1' | 'P2'; weaponId: WeaponId }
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

const SERVER_OVERRIDE_KEY = 'high_dragon_server_url_v1';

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

function normalizeBaseHttpUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://')) return 'https://' + trimmed.slice(6).replace(/\/ws$/, '');
  if (trimmed.startsWith('ws://')) return 'http://' + trimmed.slice(5).replace(/\/ws$/, '');
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.replace(/\/ws$/, '');
  }
  return 'https://' + trimmed.replace(/\/ws$/, '');
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: MultiplayerEvent) => void>();
  private queue: Record<string, unknown>[] = [];
  private pingTimer: number | null = null;
  private pollTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private wsConnectTimeout: number | null = null;
  private transport: TransportMode = 'idle';
  private eventSeq = 0;
  private manualLeave = false;

  public clientId = getClientId();
  public currentRoom: RoomSnapshot | null = null;
  public mySlot: 'P1' | 'P2' | null = null;

  public getDefaultServerOrigin(): string {
    const envWsUrl = (import.meta.env.VITE_WS_URL as string | undefined) || '';
    if (envWsUrl.trim().length > 0) {
      return normalizeBaseHttpUrl(envWsUrl);
    }
    if (isCapacitorRuntime()) {
      return 'https://highdragon.com';
    }
    if (typeof window !== 'undefined') {
      return window.location.origin;
    }
    return 'https://highdragon.com';
  }

  public getConfiguredServerOrigin(): string {
    try {
      const saved = localStorage.getItem(SERVER_OVERRIDE_KEY);
      if (saved && saved.trim().length > 0) {
        return normalizeBaseHttpUrl(saved);
      }
    } catch {
      // Ignore storage access errors
    }
    return this.getDefaultServerOrigin();
  }

  public setCustomServerOrigin(rawUrl: string): string {
    const normalized = normalizeBaseHttpUrl(rawUrl);
    try {
      if (normalized) {
        localStorage.setItem(SERVER_OVERRIDE_KEY, normalized);
      } else {
        localStorage.removeItem(SERVER_OVERRIDE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopPolling();
    this.setTransport('idle');
    return this.getConfiguredServerOrigin();
  }

  public getWsUrl(): string {
    const origin = this.getConfiguredServerOrigin();
    if (origin.startsWith('https://')) {
      return `wss://${origin.slice(8)}/ws`;
    }
    if (origin.startsWith('http://')) {
      return `ws://${origin.slice(7)}/ws`;
    }
    return `wss://${origin}/ws`;
  }

  public getHttpBaseUrl(): string {
    return this.getConfiguredServerOrigin();
  }

  public getTransportMode(): TransportMode {
    return this.transport;
  }

  private setTransport(status: TransportMode): void {
    this.transport = status;
    this.emit({
      type: 'transport:status',
      status,
      endpoint: this.getConfiguredServerOrigin(),
    });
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
        const url = `${this.getHttpBaseUrl()}/api/mabar/poll?code=${encodeURIComponent(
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
        if (typeof data.eventSeq === 'number') {
          this.eventSeq = data.eventSeq;
        }
        if (data.events && data.events.length > 0) {
          for (const ev of data.events) {
            this.handleIncomingEvent(ev);
          }
        } else if (data.room) {
          const prevJson = JSON.stringify(this.currentRoom);
          const nextJson = JSON.stringify(data.room);
          if (prevJson !== nextJson) {
            this.handleIncomingEvent({ type: 'room:state', room: data.room });
          }
        }
      } catch {
        // Transient network hiccup — next poll interval will recover
      }
    }, 350);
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

  private async fallbackQueueToHttp(): Promise<void> {
    const pending = [...this.queue];
    this.queue = [];
    if (pending.length === 0) return;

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
      const res = await fetch(`${this.getHttpBaseUrl()}/api/mabar/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: this.clientId, name, charId, weaponId }),
      });
      const data = (await res.json()) as MultiplayerEvent & { eventSeq?: number };
      if (!res.ok) {
        this.setTransport('error');
        this.emit({
          type: 'room:error',
          message:
            (data as { message?: string }).message ||
            'Gagal membuat room Mabar di server.',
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
        message: `Server Mabar (${this.getConfiguredServerOrigin()}) tidak dapat dijangkau. Cek koneksi internet atau atur Server URL di pengaturan Mabar.`,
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
      const res = await fetch(`${this.getHttpBaseUrl()}/api/mabar/join`, {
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
        message: `Server Mabar (${this.getConfiguredServerOrigin()}) tidak dapat dijangkau. Cek koneksi internet atau atur Server URL di pengaturan Mabar.`,
      });
    }
  }

  private async httpAction(payload: Record<string, unknown>): Promise<void> {
    if (!this.currentRoom) return;
    try {
      const res = await fetch(`${this.getHttpBaseUrl()}/api/mabar/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          code: this.currentRoom.code,
          clientId: this.clientId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { room?: RoomSnapshot; eventSeq?: number };
      if (data.room && payload.type === 'player:update') {
        this.handleIncomingEvent({ type: 'room:state', room: data.room });
      }
    } catch {
      // Ignore transient action errors during fallback
    }
  }

  public connect(): void {
    if (this.transport === 'http' && this.currentRoom) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.manualLeave = false;
    this.clearTimers();
    this.setTransport('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.fallbackQueueToHttp();
      return;
    }
    this.ws = ws;

    // If WebSocket handshake stalls (e.g. proxy drops WS), automatically switch to HTTP relay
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
    }, 3200);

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
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 15_000);
    };

    ws.onmessage = (event) => {
      try {
        const raw = JSON.parse(String(event.data)) as { type?: string };
        if (raw.type === 'pong') return;
        this.handleIncomingEvent(raw as MultiplayerEvent);
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onerror = () => {
      if (this.wsConnectTimeout !== null) {
        window.clearTimeout(this.wsConnectTimeout);
        this.wsConnectTimeout = null;
      }
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.queue.length > 0) {
        void this.fallbackQueueToHttp();
      } else if (this.currentRoom && !this.manualLeave) {
        this.startPolling();
      } else {
        this.setTransport('error');
      }
    };

    ws.onclose = () => {
      if (this.wsConnectTimeout !== null) {
        window.clearTimeout(this.wsConnectTimeout);
        this.wsConnectTimeout = null;
      }
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.manualLeave) return;

      if (this.queue.length > 0) {
        void this.fallbackQueueToHttp();
        return;
      }

      if (this.currentRoom) {
        this.emit({ type: 'disconnected' });
        // Attempt seamless WS reconnect or HTTP relay fallback if inside a room
        const roomCode = this.currentRoom.code;
        const pInfo = this.mySlot === 'P2' ? this.currentRoom.p2 : this.currentRoom.p1;
        this.reconnectTimer = window.setTimeout(() => {
          if (this.currentRoom && !this.manualLeave) {
            this.joinRoom(
              roomCode,
              pInfo?.name || 'Fighter',
              pInfo?.charId || 'viper',
              pInfo?.weaponId || 'tactical_knife'
            );
          }
        }, 1200);
      } else if (this.transport !== 'http') {
        this.setTransport('idle');
      }
    };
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

  private send(payload: Record<string, unknown>): void {
    if (this.transport === 'http' && this.currentRoom) {
      void this.httpAction(payload);
      return;
    }
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.queue.push(payload);
    }
  }

  public createRoom(name: string, charId: CharacterId, weaponId: WeaponId): void {
    this.stopPolling();
    this.send({ type: 'room:create', clientId: this.clientId, name, charId, weaponId });
  }

  public joinRoom(code: string, name: string, charId: CharacterId, weaponId: WeaponId): void {
    this.stopPolling();
    this.send({
      type: 'room:join',
      code: code.trim().toUpperCase(),
      clientId: this.clientId,
      name,
      charId,
      weaponId,
    });
  }

  public updatePlayer(charId: CharacterId, weaponId: WeaponId, name?: string): void {
    if (!this.currentRoom) return;
    this.send({ type: 'player:update', charId, weaponId, name });
  }

  public startMatch(): void {
    this.send({ type: 'match:start' });
  }

  public requestRematch(): void {
    this.send({ type: 'match:rematch' });
  }

  public endMatch(): void {
    if (!this.currentRoom) return;
    this.send({ type: 'match:ended' });
  }

  public switchWeapon(weaponId: WeaponId): void {
    this.send({ type: 'weapon:switch', weaponId });
  }

  public syncAim(angleDeg: number, powerPct: number, pulling: boolean): void {
    this.send({ type: 'aim:sync', angleDeg, powerPct, pulling });
  }

  public fireShot(angleDeg: number, powerPct: number, weaponId: WeaponId): void {
    this.send({ type: 'shot:fire', angleDeg, powerPct, weaponId });
  }

  public leaveRoom(): void {
    this.manualLeave = true;
    if (this.currentRoom) {
      if (this.transport === 'http') {
        void this.httpAction({ type: 'room:leave' });
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'room:leave' }));
      }
    }
    this.clearTimers();
    this.stopPolling();
    this.queue = [];
    this.currentRoom = null;
    this.mySlot = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setTransport('idle');
  }
}

export const multiplayerClient = new MultiplayerClient();
