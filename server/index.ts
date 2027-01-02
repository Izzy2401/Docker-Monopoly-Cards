import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomManager, type SocketContext } from './rooms';
import type { ClientMessage, ServerMessage } from '../src/online/protocol';

const PORT = Number(process.env.PORT ?? 3002);
const DIST = resolve(process.cwd(), 'dist');
const clients = new Map<WebSocket, SocketContext>();
const alive = new Map<WebSocket, boolean>();

function send(socket: WebSocket, message: ServerMessage) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

const rooms = new RoomManager(
  (roomCode, playerId, message) => {
    for (const [socket, context] of clients) {
      if (context.roomCode === roomCode && (!playerId || context.playerId === playerId)) send(socket, message);
    }
  },
  () => {
    const lobbies = rooms.publicLobbies();
    for (const [socket, context] of clients) {
      if (!context.roomCode) send(socket, { type: 'lobbies', lobbies });
    }
  },
);

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

async function serveStatic(request: IncomingMessage, response: ServerResponse, pathname: string) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end('Method not allowed');
    return;
  }
  let decoded = pathname;
  try { decoded = decodeURIComponent(pathname); } catch { response.writeHead(400).end('Bad path'); return; }
  const requested = resolve(DIST, `.${normalize(decoded)}`);
  if (!requested.startsWith(DIST)) { response.writeHead(403).end('Forbidden'); return; }
  let file = requested;
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(DIST, 'index.html');
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'same-origin',
      'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
  if (url.pathname === '/api/health') {
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ status: 'ok', sessions: rooms.publicLobbies().length }));
    return;
  }
  if (url.pathname === '/api/lobbies' && request.method === 'GET') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ lobbies: rooms.publicLobbies() }));
    return;
  }
  await serveStatic(request, response, url.pathname);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16_384 });

wss.on('connection', (socket) => {
  const context: SocketContext = {};
  clients.set(socket, context);
  alive.set(socket, true);
  const actionTimes: number[] = [];
  socket.on('pong', () => { alive.set(socket, true); });
  socket.on('close', () => {
    clients.delete(socket);
    alive.delete(socket);
    rooms.markDisconnected(context);
  });
  socket.on('error', () => socket.terminate());
  socket.on('message', (raw) => {
    try {
      const message = JSON.parse(raw.toString()) as ClientMessage;
      if (message.type === 'action') {
        const now = Date.now();
        while (actionTimes.length && actionTimes[0] < now - 1000) actionTimes.shift();
        if (actionTimes.length >= 20) throw new Error('Too many moves. Slow down for a moment.');
        actionTimes.push(now);
      }
      switch (message.type) {
        case 'create_room': {
          const result = rooms.createRoom(context, message);
          send(socket, { type: 'joined', room: rooms.snapshotFor(context, rooms.roomFor(context)), playerId: result.playerId, token: result.token });
          break;
        }
        case 'join_room': {
          const result = rooms.joinRoom(context, message);
          send(socket, { type: 'joined', room: rooms.snapshotFor(context, rooms.roomFor(context)), playerId: result.playerId, token: result.token });
          break;
        }
        case 'reconnect': {
          const result = rooms.reconnect(context, message);
          send(socket, { type: 'joined', room: rooms.snapshotFor(context, rooms.roomFor(context)), playerId: result.playerId, token: result.token });
          break;
        }
        case 'leave_room':
          send(socket, { type: 'left' });
          rooms.leaveRoom(context);
          break;
        case 'set_privacy': rooms.setPrivacy(context, message.isPrivate); break;
        case 'start_game': rooms.startGame(context); break;
        case 'return_to_lobby': rooms.returnToLobby(context); break;
        case 'kick_player': rooms.kickPlayer(context, message.playerId); break;
        case 'add_bot': rooms.addBot(context); break;
        case 'set_bot_speed': rooms.setBotSpeed(context, message.botSpeed); break;
        case 'chat': rooms.chat(context, message.text); break;
        case 'action': rooms.action(context, message.command); break;
        case 'list_lobbies': send(socket, { type: 'lobbies', lobbies: rooms.publicLobbies() }); break;
        default: throw new Error('Unknown request.');
      }
    } catch (error) {
      send(socket, { type: 'error', message: error instanceof Error ? error.message : 'The request could not be completed.' });
    }
  });
});

const heartbeat = setInterval(() => {
  for (const socket of clients.keys()) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    if (!alive.get(socket)) { socket.terminate(); continue; }
    alive.set(socket, false);
    socket.ping();
  }
}, 30_000);
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Deal House is hosting online tables on port ${PORT}`);
});
