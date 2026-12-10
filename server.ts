import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface PlayerSlot {
  slot: 'P1' | 'P2';
  clientId: string;
  name: string;
  charId: string;
  weaponId: string;
  ready: boolean;
  connected: boolean;
  lastSeen: number;
  ws: WebSocket | null;
}

interface RoomEventRecord {
  seq: number;
  exclude?: 'P1' | 'P2';
  payload: Record<string, unknown>;
}

interface RoomState {
  code: string;
  p1: PlayerSlot;
  p2: PlayerSlot | null;
  status: 'LOBBY' | 'PLAYING';
  turn: 'P1' | 'P2';
  round: number;
  wind: number;
  mapId: string;
  turnSeq: number;
  eventSeq: number;
  events: RoomEventRecord[];
  createdAt: number;
}

const MAP_POOL = [
  'volcanic_maw',
  'glacial_spire',
  'desert_oasis',
];

const rooms = new Map<string, RoomState>();
let lastServerMap: string | null = null;

function pickRandomMap(): string {
  const pool = lastServerMap ? MAP_POOL.filter((m) => m !== lastServerMap) : MAP_POOL;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastServerMap = chosen;
  return chosen;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function rollWind(): number {
  return Math.round((Math.random() * 14 - 7) * 10) / 10;
}

function serializeRoom(room: RoomState) {
  return {
    code: room.code,
    status: room.status,
    turn: room.turn,
    round: room.round,
    wind: room.wind,
    mapId: room.mapId,
    turnSeq: room.turnSeq,
    p1: {
      slot: room.p1.slot,
      name: room.p1.name,
      charId: room.p1.charId,
      weaponId: room.p1.weaponId,
      ready: room.p1.ready,
      connected: room.p1.connected,
    },
    p2: room.p2
      ? {
          slot: room.p2.slot,
          name: room.p2.name,
          charId: room.p2.charId,
          weaponId: room.p2.weaponId,
          ready: room.p2.ready,
          connected: room.p2.connected,
        }
      : null,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(
  room: RoomState,
  payload: Record<string, unknown>,
  excludeSlot?: 'P1' | 'P2'
): void {
  room.eventSeq += 1;
  room.events.push({ seq: room.eventSeq, exclude: excludeSlot, payload });
  if (room.events.length > 100) {
    room.events.shift();
  }
  if (excludeSlot !== 'P1') sendJson(room.p1.ws, payload);
  if (room.p2 && excludeSlot !== 'P2') sendJson(room.p2.ws, payload);
}

function createRoomForPlayer(msg: Record<string, unknown>, ws: WebSocket | null) {
  const code = generateRoomCode();
  const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
  const now = Date.now();
  const room: RoomState = {
    code,
    p1: {
      slot: 'P1',
      clientId,
      name: String(msg.name || 'Player 1').slice(0, 20),
      charId: String(msg.charId || 'viper'),
      weaponId: String(msg.weaponId || 'tactical_knife'),
      ready: true,
      connected: true,
      lastSeen: now,
      ws,
    },
    p2: null,
    status: 'LOBBY',
    turn: 'P1',
    round: 1,
    wind: rollWind(),
    mapId: pickRandomMap(),
    turnSeq: 0,
    eventSeq: 0,
    events: [],
    createdAt: now,
  };
  rooms.set(code, room);
  return { slot: 'P1' as const, room };
}

function joinRoomForPlayer(
  msg: Record<string, unknown>,
  ws: WebSocket | null
):
  | { ok: true; slot: 'P1' | 'P2'; room: RoomState }
  | { ok: false; message: string } {
  const code = String(msg.code || '').trim().toUpperCase();
  const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
  const room = rooms.get(code);
  if (!room) {
    return { ok: false, message: `Room ${code} tidak ditemukan.` };
  }

  const now = Date.now();

  if (room.p1.clientId === clientId) {
    room.p1.ws = ws;
    room.p1.connected = true;
    room.p1.lastSeen = now;
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P1');
    return { ok: true, slot: 'P1', room };
  }

  if (room.p2 && room.p2.clientId === clientId) {
    room.p2.ws = ws;
    room.p2.connected = true;
    room.p2.lastSeen = now;
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P2');
    return { ok: true, slot: 'P2', room };
  }

  if (room.p2 && room.p2.connected) {
    return { ok: false, message: `Room ${code} sudah penuh (2/2 pemain).` };
  }

  room.p2 = {
    slot: 'P2',
    clientId,
    name: String(msg.name || 'Player 2').slice(0, 20),
    charId: String(msg.charId || 'ironclad'),
    weaponId: String(msg.weaponId || 'plasma_grenade'),
    ready: true,
    connected: true,
    lastSeen: now,
    ws,
  };
  broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
  return { ok: true, slot: 'P2', room };
}

function handleRoomAction(
  room: RoomState,
  slot: 'P1' | 'P2',
  type: string,
  msg: Record<string, unknown>
): void {
  const player = slot === 'P1' ? room.p1 : room.p2;
  if (!player) return;
  player.lastSeen = Date.now();
  player.connected = true;

  if (type === 'player:update') {
    if (msg.charId) player.charId = String(msg.charId);
    if (msg.weaponId) player.weaponId = String(msg.weaponId);
    if (msg.name) player.name = String(msg.name).slice(0, 20);
    if (typeof msg.ready === 'boolean') player.ready = msg.ready;
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (type === 'match:start' && slot === 'P1' && room.p2) {
    room.status = 'PLAYING';
    room.turn = 'P1';
    room.round = 1;
    room.wind = rollWind();
    room.mapId = pickRandomMap();
    room.turnSeq = 0;
    broadcastRoom(room, { type: 'match:started', room: serializeRoom(room) });
    return;
  }

  if (type === 'match:rematch' && room.p2) {
    room.status = 'PLAYING';
    room.turn = 'P1';
    room.round = 1;
    room.wind = rollWind();
    room.mapId = pickRandomMap();
    room.turnSeq = 0;
    broadcastRoom(room, { type: 'match:started', room: serializeRoom(room) });
    return;
  }

  if (type === 'weapon:switch' && room.status === 'PLAYING' && room.turn === slot) {
    const weaponId = String(msg.weaponId || player.weaponId);
    player.weaponId = weaponId;
    broadcastRoom(room, { type: 'weapon:switched', slot, weaponId }, slot);
    return;
  }

  if (type === 'step:move' && room.status === 'PLAYING' && room.turn === slot) {
    const dir = Number(msg.dir) < 0 ? -1 : 1;
    broadcastRoom(room, { type: 'step:moved', slot, dir }, slot);
    return;
  }

  if (type === 'aim:sync' && room.status === 'PLAYING' && room.turn === slot) {
    broadcastRoom(
      room,
      {
        type: 'aim:synced',
        slot,
        angleDeg: Number(msg.angleDeg || 34),
        powerPct: Number(msg.powerPct || 68),
        pulling: Boolean(msg.pulling),
      },
      slot
    );
    return;
  }

  if (type === 'shot:fire' && room.status === 'PLAYING' && room.turn === slot) {
    const angleDeg = Math.max(4, Math.min(82, Number(msg.angleDeg || 35)));
    const powerPct = Math.max(15, Math.min(100, Number(msg.powerPct || 65)));
    const weaponId = String(msg.weaponId || player.weaponId);
    player.weaponId = weaponId;

    const nextTurn = slot === 'P1' ? 'P2' : 'P1';
    const nextRound = nextTurn === 'P1' ? room.round + 1 : room.round;
    const nextWind = nextTurn === 'P1' ? rollWind() : room.wind;

    room.turnSeq += 1;
    room.turn = nextTurn;
    room.round = nextRound;
    room.wind = nextWind;

    broadcastRoom(room, {
      type: 'shot:fired',
      turnSeq: room.turnSeq,
      owner: slot,
      angleDeg,
      powerPct,
      weaponId,
      nextTurn,
      nextRound,
      nextWind,
    });
    return;
  }

  if (type === 'match:ended') {
    room.status = 'LOBBY';
    broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
    return;
  }

  if (type === 'room:leave') {
    player.connected = false;
    player.ws = null;
    if (slot === 'P2') {
      room.p2 = null;
      room.status = 'LOBBY';
      broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P2');
    } else if (!room.p2 || !room.p2.connected) {
      rooms.delete(room.code);
    } else {
      broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P1');
    }
  }
}

// Cleanup stale rooms and mark timed-out HTTP polling players offline
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (!room.p1.ws && room.p1.connected && now - room.p1.lastSeen > 22_000) {
      room.p1.connected = false;
      broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P1');
    }
    if (room.p2 && !room.p2.ws && room.p2.connected && now - room.p2.lastSeen > 22_000) {
      room.p2.connected = false;
      broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P2');
    }

    const p1Dead = !room.p1.connected;
    const p2Dead = !room.p2 || !room.p2.connected;
    if (now - room.createdAt > 7_200_000 || (p1Dead && p2Dead && now - room.createdAt > 120_000)) {
      rooms.delete(code);
    }
  }
}, 15_000);

async function startServer() {
  const app = express();
  app.use(express.json());

  // Allow cross-origin requests for APK / Capacitor shells & REST fallback
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, transport: ['ws', 'http'] });
  });

  // HTTP REST + Polling fallback endpoints for Mabar rooms (when WebSockets are blocked by proxies)
  app.post('/api/mabar/create', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const { slot, room } = createRoomForPlayer(body, null);
    res.json({
      type: 'room:joined',
      slot,
      room: serializeRoom(room),
      eventSeq: room.eventSeq,
    });
  });

  app.post('/api/mabar/join', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const result = joinRoomForPlayer(body, null);
    if (!result.ok) {
      res.status(404).json({ type: 'room:error', message: result.message });
      return;
    }
    res.json({
      type: 'room:joined',
      slot: result.slot,
      room: serializeRoom(result.room),
      eventSeq: result.room.eventSeq,
    });
  });

  app.get('/api/mabar/poll', (req, res) => {
    const code = String(req.query.code || '').trim().toUpperCase();
    const clientId = String(req.query.clientId || '');
    const since = Number(req.query.since || 0);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ type: 'room:error', message: `Room ${code} tidak ditemukan.` });
      return;
    }

    let slot: 'P1' | 'P2' | null = null;
    if (room.p1.clientId === clientId) {
      slot = 'P1';
      room.p1.lastSeen = Date.now();
      if (!room.p1.connected) {
        room.p1.connected = true;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P1');
      }
    } else if (room.p2 && room.p2.clientId === clientId) {
      slot = 'P2';
      room.p2.lastSeen = Date.now();
      if (!room.p2.connected) {
        room.p2.connected = true;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P2');
      }
    }

    const events = room.events.filter((ev) => ev.seq > since && (!slot || ev.exclude !== slot));
    res.json({
      room: serializeRoom(room),
      eventSeq: room.eventSeq,
      events: events.map((ev) => ev.payload),
    });
  });

  app.post('/api/mabar/action', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const code = String(body.code || '').trim().toUpperCase();
    const clientId = String(body.clientId || '');
    const type = String(body.type || '');
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, message: `Room ${code} tidak ditemukan.` });
      return;
    }

    const slot: 'P1' | 'P2' | null =
      room.p1.clientId === clientId
        ? 'P1'
        : room.p2 && room.p2.clientId === clientId
          ? 'P2'
          : null;
    if (!slot) {
      res.status(403).json({ ok: false, message: 'Pemain tidak terdaftar di room ini.' });
      return;
    }

    handleRoomAction(room, slot, type, body);
    res.json({ ok: true, room: serializeRoom(room), eventSeq: room.eventSeq });
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD || process.env.DISABLE_HMR === 'true') {
      socket.destroy();
    }
  });

  // WebSocket heartbeat keepalive (prevents Cloud Run / mobile proxy idle disconnects)
  const wsAlive = new WeakMap<WebSocket, boolean>();
  const pingInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (wsAlive.get(client) === false) {
        client.terminate();
        continue;
      }
      wsAlive.set(client, false);
      client.ping();
    }
  }, 20_000);

  wss.on('close', () => {
    clearInterval(pingInterval);
  });

  wss.on('connection', (ws) => {
    wsAlive.set(ws, true);
    ws.on('pong', () => {
      wsAlive.set(ws, true);
    });

    let boundRoomCode: string | null = null;
    let boundSlot: 'P1' | 'P2' | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'room:create') {
        const { slot, room } = createRoomForPlayer(msg, ws);
        boundRoomCode = room.code;
        boundSlot = slot;
        sendJson(ws, { type: 'room:joined', slot, room: serializeRoom(room) });
        return;
      }

      if (type === 'room:join') {
        const result = joinRoomForPlayer(msg, ws);
        if (!result.ok) {
          sendJson(ws, { type: 'room:error', message: result.message });
          return;
        }
        boundRoomCode = result.room.code;
        boundSlot = result.slot;
        sendJson(ws, {
          type: 'room:joined',
          slot: result.slot,
          room: serializeRoom(result.room),
        });
        return;
      }

      if (!boundRoomCode || !boundSlot) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;

      handleRoomAction(room, boundSlot, type, msg);
      if (type === 'room:leave') {
        boundRoomCode = null;
        boundSlot = null;
      }
    });

    ws.on('close', () => {
      if (!boundRoomCode || !boundSlot) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;
      const slotObj = boundSlot === 'P1' ? room.p1 : room.p2;
      if (slotObj && slotObj.ws === ws) {
        slotObj.connected = false;
        slotObj.ws = null;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, boundSlot);
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrEnabled ? { ws: { server: httpServer }, hmr: true } : { hmr: false }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Project: High Dragon server listening on port ${PORT}`);
  });
}

startServer();
