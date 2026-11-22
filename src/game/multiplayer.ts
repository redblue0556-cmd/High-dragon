import { CharacterId, RoomSnapshot, WeaponId } from './types';

export type MultiplayerEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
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

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: MultiplayerEvent) => void>();
  private queue: unknown[] = [];
  public clientId = getClientId();
  public currentRoom: RoomSnapshot | null = null;
  public mySlot: 'P1' | 'P2' | null = null;

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const envWsUrl = import.meta.env.VITE_WS_URL as string | undefined;
    const isCapacitorNative =
      window.location.protocol === 'capacitor:' ||
      (window.location.hostname === 'localhost' && window.location.port === '');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url =
      envWsUrl && envWsUrl.trim().length > 0
        ? envWsUrl.trim()
        : isCapacitorNative
          ? 'wss://highdragon.com/ws'
          : `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.emit({ type: 'connected' });
      while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const payload = this.queue.shift();
        ws.send(JSON.stringify(payload));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as MultiplayerEvent;
        if (data.type === 'room:joined') {
          this.mySlot = data.slot;
          this.currentRoom = data.room;
        } else if (data.type === 'room:state' || data.type === 'match:started') {
          this.currentRoom = data.room;
        }
        this.emit(data);
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.emit({ type: 'disconnected' });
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

  private send(payload: unknown): void {
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.queue.push(payload);
    }
  }

  public createRoom(name: string, charId: CharacterId, weaponId: WeaponId): void {
    this.send({ type: 'room:create', clientId: this.clientId, name, charId, weaponId });
  }

  public joinRoom(code: string, name: string, charId: CharacterId, weaponId: WeaponId): void {
    this.send({ type: 'room:join', code: code.trim().toUpperCase(), clientId: this.clientId, name, charId, weaponId });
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
    this.currentRoom = null;
    this.mySlot = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
