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
  ws: WebSocket | null;
}

interface RoomState {
  code: string;
  p1: PlayerSlot;
  p2: PlayerSlot | null;
  status: 'LOBBY' | 'PLAYING';
  turn: 'P1' | 'P2';
  round: number;
  wind: number;
  turnSeq: number;
  createdAt: number;
}

const rooms = new Map<string, RoomState>();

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

function broadcastRoom(room: RoomState, payload: unknown, excludeSlot?: 'P1' | 'P2'): void {
  if (excludeSlot !== 'P1') sendJson(room.p1.ws, payload);
  if (room.p2 && excludeSlot !== 'P2') sendJson(room.p2.ws, payload);
}

// Cleanup stale rooms older than 2 hours
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const p1Dead = !room.p1.connected;
    const p2Dead = !room.p2 || !room.p2.connected;
    if (now - room.createdAt > 7_200_000 || (p1Dead && p2Dead && now - room.createdAt > 120_000)) {
      rooms.delete(code);
    }
  }
}, 60_000);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws) => {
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

      if (type === 'room:create') {
        const code = generateRoomCode();
        const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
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
            ws,
          },
          p2: null,
          status: 'LOBBY',
          turn: 'P1',
          round: 1,
          wind: rollWind(),
          turnSeq: 0,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        boundRoomCode = code;
        boundSlot = 'P1';
        sendJson(ws, { type: 'room:joined', slot: 'P1', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const clientId = String(msg.clientId || Math.random().toString(36).slice(2));
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} tidak ditemukan.` });
          return;
        }

        // Reconnect existing slot if matching clientId
        if (room.p1.clientId === clientId) {
          room.p1.ws = ws;
          room.p1.connected = true;
          boundRoomCode = code;
          boundSlot = 'P1';
          sendJson(ws, { type: 'room:joined', slot: 'P1', room: serializeRoom(room) });
          broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P1');
          return;
        }

        if (room.p2 && room.p2.clientId === clientId) {
          room.p2.ws = ws;
          room.p2.connected = true;
          boundRoomCode = code;
          boundSlot = 'P2';
          sendJson(ws, { type: 'room:joined', slot: 'P2', room: serializeRoom(room) });
          broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, 'P2');
          return;
        }

        if (room.p2 && room.p2.connected) {
          sendJson(ws, { type: 'room:error', message: `Room ${code} sudah penuh (2/2 pemain).` });
          return;
        }

        room.p2 = {
          slot: 'P2',
          clientId,
          name: String(msg.name || 'Player 2').slice(0, 20),
          charId: String(msg.charId || 'ironclad'),
          weaponId: String(msg.weaponId || 'plasma_grenade'),
          ready: true,
          connected: true,
          ws,
        };
        boundRoomCode = code;
        boundSlot = 'P2';
        sendJson(ws, { type: 'room:joined', slot: 'P2', room: serializeRoom(room) });
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (!boundRoomCode || !boundSlot) return;
      const room = rooms.get(boundRoomCode);
      if (!room) return;

      const player = boundSlot === 'P1' ? room.p1 : room.p2;
      if (!player) return;

      if (type === 'player:update') {
        if (msg.charId) player.charId = String(msg.charId);
        if (msg.weaponId) player.weaponId = String(msg.weaponId);
        if (msg.name) player.name = String(msg.name).slice(0, 20);
        if (typeof msg.ready === 'boolean') player.ready = msg.ready;
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'match:start' && boundSlot === 'P1' && room.p2) {
        room.status = 'PLAYING';
        room.turn = 'P1';
        room.round = 1;
        room.wind = rollWind();
        room.turnSeq = 0;
        broadcastRoom(room, { type: 'match:started', room: serializeRoom(room) });
        return;
      }

      if (type === 'match:rematch' && room.p2) {
        room.status = 'PLAYING';
        room.turn = 'P1';
        room.round = 1;
        room.wind = rollWind();
        room.turnSeq = 0;
        broadcastRoom(room, { type: 'match:started', room: serializeRoom(room) });
        return;
      }

      if (type === 'weapon:switch' && room.status === 'PLAYING' && room.turn === boundSlot) {
        const weaponId = String(msg.weaponId || player.weaponId);
        player.weaponId = weaponId;
        broadcastRoom(
          room,
          { type: 'weapon:switched', slot: boundSlot, weaponId },
          boundSlot
        );
        return;
      }

      if (type === 'aim:sync' && room.status === 'PLAYING' && room.turn === boundSlot) {
        broadcastRoom(
          room,
          {
            type: 'aim:synced',
            slot: boundSlot,
            angleDeg: Number(msg.angleDeg || 34),
            powerPct: Number(msg.powerPct || 68),
            pulling: Boolean(msg.pulling),
          },
          boundSlot
        );
        return;
      }

      if (type === 'shot:fire' && room.status === 'PLAYING' && room.turn === boundSlot) {
        const angleDeg = Math.max(4, Math.min(82, Number(msg.angleDeg || 35)));
        const powerPct = Math.max(15, Math.min(100, Number(msg.powerPct || 65)));
        const weaponId = String(msg.weaponId || player.weaponId);
        player.weaponId = weaponId;

        const nextTurn = boundSlot === 'P1' ? 'P2' : 'P1';
        const nextRound = nextTurn === 'P1' ? room.round + 1 : room.round;
        const nextWind = nextTurn === 'P1' ? rollWind() : room.wind;

        room.turnSeq += 1;
        room.turn = nextTurn;
        room.round = nextRound;
        room.wind = nextWind;

        broadcastRoom(room, {
          type: 'shot:fired',
          turnSeq: room.turnSeq,
          owner: boundSlot,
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
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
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
