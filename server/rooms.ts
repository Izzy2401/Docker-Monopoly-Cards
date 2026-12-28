import { randomUUID } from 'node:crypto';
import { createGame } from '../src/game/engine';
import { executeCommand } from '../src/game/commands';
import type { GameCommand } from '../src/game/commands';
import type { Card, GameState } from '../src/game/types';
import type {
  ClientMessage, PublicLobby, RoomChatMessage, RoomSnapshot, ServerMessage,
} from '../src/online/protocol';

interface RoomPlayer {
  id: string;
  name: string;
  token: string;
  connected: boolean;
  disconnectTimer?: ReturnType<typeof setTimeout>;
}

interface Room {
  code: string;
  name: string;
  isPrivate: boolean;
  status: 'waiting' | 'playing';
  hostId: string;
  players: RoomPlayer[];
  game?: GameState;
  chat: RoomChatMessage[];
  createdAt: number;
}

export interface SocketContext {
  roomCode?: string;
  playerId?: string;
}

const MAX_PLAYERS = 5;
const MAX_ROOMS = 100;
const DISCONNECT_GRACE_MS = 120_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function cleanName(value: unknown, fallback = 'Player') {
  const name = typeof value === 'string' ? value.replace(/[<>]/g, '').trim().slice(0, 18) : '';
  return name || fallback;
}

function cleanRoomName(value: unknown, hostName: string) {
  const name = typeof value === 'string' ? value.replace(/[<>]/g, '').trim().slice(0, 28) : '';
  return name || `${hostName}’s table`;
}

function sanitizeGame(game: GameState, viewerId: string): GameState {
  const view = structuredClone(game);
  for (const player of view.players) {
    if (player.id === viewerId) continue;
    player.hand = player.hand.map((_, index): Card => ({
      id: `hidden-${player.id}-${index}`,
      kind: 'money', name: 'Hidden card', value: 0, colors: [],
    }));
  }
  return view;
}

export class RoomManager {
  private rooms = new Map<string, Room>();

  constructor(
    private readonly broadcastRoom: (roomCode: string, playerId: string | undefined, message: ServerMessage) => void,
    private readonly broadcastLobbies: () => void,
  ) {}

  publicLobbies(): PublicLobby[] {
    return [...this.rooms.values()]
      .filter((room) => !room.isPrivate)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50)
      .map((room) => ({
        code: room.code,
        name: room.name,
        hostName: this.player(room, room.hostId)?.name ?? 'Host',
        players: room.players.length,
        maxPlayers: MAX_PLAYERS,
        status: room.status,
      }));
  }

  createRoom(context: SocketContext, message: Extract<ClientMessage, { type: 'create_room' }>) {
    if (this.rooms.size >= MAX_ROOMS) throw new Error('The server has reached its room limit. Please try again shortly.');
    this.leaveRoom(context);
    const hostName = cleanName(message.hostName);
    const room: Room = {
      code: this.uniqueCode(), name: cleanRoomName(message.roomName, hostName),
      isPrivate: Boolean(message.isPrivate), status: 'waiting', hostId: '',
      players: [], chat: [], createdAt: Date.now(),
    };
    const host = this.newPlayer(hostName);
    room.hostId = host.id;
    room.players.push(host);
    this.rooms.set(room.code, room);
    context.roomCode = room.code;
    context.playerId = host.id;
    this.broadcast(room);
    this.broadcastLobbies();
    return { room, playerId: host.id, token: host.token };
  }

  joinRoom(context: SocketContext, message: Extract<ClientMessage, { type: 'join_room' }>) {
    const code = String(message.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const room = this.rooms.get(code);
    if (!room) throw new Error('That room code was not found. Check the code and try again.');
    if (room.status !== 'waiting') throw new Error('That game has already started.');
    if (room.players.length >= MAX_PLAYERS) throw new Error('That table is full.');
    this.leaveRoom(context);
    const player = this.newPlayer(cleanName(message.name));
    room.players.push(player);
    context.roomCode = room.code;
    context.playerId = player.id;
    this.broadcast(room);
    this.broadcastLobbies();
    return { room, playerId: player.id, token: player.token };
  }

  reconnect(context: SocketContext, message: Extract<ClientMessage, { type: 'reconnect' }>) {
    const room = this.rooms.get(String(message.code ?? '').toUpperCase());
    const player = room?.players.find((candidate) => candidate.id === message.playerId && candidate.token === message.token);
    if (!room || !player) throw new Error('Your previous seat is no longer available.');
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.connected = true;
    context.roomCode = room.code;
    context.playerId = player.id;
    this.broadcast(room);
    return { room, playerId: player.id, token: player.token };
  }

  leaveRoom(context: SocketContext) {
    const room = context.roomCode ? this.rooms.get(context.roomCode) : undefined;
    const player = room?.players.find((candidate) => candidate.id === context.playerId);
    context.roomCode = undefined;
    context.playerId = undefined;
    if (!room || !player) return;
    this.removePlayer(room, player);
  }

  markDisconnected(context: SocketContext) {
    const room = context.roomCode ? this.rooms.get(context.roomCode) : undefined;
    const player = room?.players.find((candidate) => candidate.id === context.playerId);
    if (!room || !player) return;
    player.connected = false;
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = setTimeout(() => {
      if (!player.connected) this.removePlayer(room, player);
    }, DISCONNECT_GRACE_MS);
    this.broadcast(room);
  }

  setPrivacy(context: SocketContext, isPrivate: boolean) {
    const { room, player } = this.requirePlayer(context);
    if (player.id !== room.hostId) throw new Error('Only the host can change room visibility.');
    room.isPrivate = Boolean(isPrivate);
    this.broadcast(room);
    this.broadcastLobbies();
  }

  startGame(context: SocketContext) {
    const { room, player } = this.requirePlayer(context);
    if (player.id !== room.hostId) throw new Error('Only the host can start the game.');
    if (room.status !== 'waiting') throw new Error('The game has already started.');
    if (room.players.length < 2) throw new Error('At least two players are needed to start.');
    if (room.players.some((candidate) => !candidate.connected)) throw new Error('Wait for disconnected players to reconnect before starting.');
    room.game = createGame(room.players.map((candidate) => ({ id: candidate.id, name: candidate.name, isBot: false })));
    room.status = 'playing';
    room.chat.push({ id: randomUUID(), playerId: 'system', name: 'Table', text: 'The game has started. Three complete sets win!', at: Date.now() });
    this.broadcast(room);
    this.broadcastLobbies();
  }

  returnToLobby(context: SocketContext) {
    const { room, player } = this.requirePlayer(context);
    if (player.id !== room.hostId) throw new Error('Only the host can open a new table.');
    room.game = undefined;
    room.status = 'waiting';
    this.broadcast(room);
    this.broadcastLobbies();
  }

  action(context: SocketContext, command: GameCommand) {
    const { room, player } = this.requirePlayer(context);
    if (!room.game || room.status !== 'playing') throw new Error('There is no active game.');
    room.game = executeCommand(room.game, command, player.id);
    this.broadcast(room);
  }

  chat(context: SocketContext, text: string) {
    const { room, player } = this.requirePlayer(context);
    const clean = text.trim().slice(0, 240);
    if (!clean) return;
    room.chat.push({ id: randomUUID(), playerId: player.id, name: player.name, text: clean, at: Date.now() });
    if (room.chat.length > 50) room.chat.shift();
    this.broadcast(room);
  }

  kickPlayer(context: SocketContext, playerId: string) {
    const { room, player } = this.requirePlayer(context);
    if (player.id !== room.hostId) throw new Error('Only the host can remove players.');
    if (room.status !== 'waiting') throw new Error('Players cannot be removed after the game starts.');
    const target = this.player(room, playerId);
    if (!target || target.id === room.hostId) throw new Error('Choose another player to remove.');
    this.removePlayer(room, target);
    this.broadcast(room);
    this.broadcastLobbies();
  }

  roomFor(context: SocketContext) {
    const { room } = this.requirePlayer(context);
    return room;
  }

  snapshotFor(context: SocketContext, room: Room): RoomSnapshot {
    return this.snapshot(room, context.playerId);
  }

  private requirePlayer(context: SocketContext) {
    const room = context.roomCode ? this.rooms.get(context.roomCode) : undefined;
    const player = room?.players.find((candidate) => candidate.id === context.playerId);
    if (!room || !player) throw new Error('Join a room before doing that.');
    return { room, player };
  }

  private newPlayer(name: string): RoomPlayer {
    return { id: `player-${randomUUID()}`, name, token: randomUUID(), connected: true };
  }

  private player(room: Room, playerId: string) {
    return room.players.find((player) => player.id === playerId);
  }

  private uniqueCode() {
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  private removePlayer(room: Room, player: RoomPlayer) {
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    room.players = room.players.filter((candidate) => candidate.id !== player.id);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      this.broadcastLobbies();
      return;
    }
    if (room.hostId === player.id) room.hostId = room.players[0].id;
    this.broadcast(room);
    this.broadcastLobbies();
  }

  private snapshot(room: Room, viewerId?: string): RoomSnapshot {
    return {
      code: room.code, name: room.name, isPrivate: room.isPrivate, status: room.status,
      hostId: room.hostId, createdAt: room.createdAt,
      players: room.players.map((player) => ({ id: player.id, name: player.name, connected: player.connected, isHost: player.id === room.hostId })),
      game: room.game && viewerId ? sanitizeGame(room.game, viewerId) : undefined,
      chat: room.chat.slice(-30),
    };
  }

  private broadcast(room: Room) {
    for (const player of room.players) {
      this.broadcastRoom(room.code, player.id, { type: 'snapshot', room: this.snapshot(room, player.id) });
    }
  }
}
