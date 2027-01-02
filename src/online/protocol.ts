import type { GameCommand } from '../game/commands';
import type { GameState } from '../game/types';
import type { BotSpeed, Difficulty } from '../settings';

export type RoomStatus = 'waiting' | 'playing';

export interface PublicLobby {
  code: string;
  name: string;
  hostName: string;
  players: number;
  /** How many of those seats are computer players. */
  bots: number;
  maxPlayers: number;
  status: RoomStatus;
}

export interface RoomPlayerView {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  isBot: boolean;
  /** Only set for computer players. */
  difficulty?: Difficulty;
}

export interface RoomChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  isPrivate: boolean;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayerView[];
  /** How long the computer pauses between moves in this room. */
  botSpeed: BotSpeed;
  game?: GameState;
  chat: RoomChatMessage[];
  createdAt: number;
}

export type ClientMessage =
  | { type: 'create_room'; hostName: string; roomName?: string; isPrivate: boolean }
  | { type: 'join_room'; code: string; name: string }
  | { type: 'reconnect'; code: string; playerId: string; token: string }
  | { type: 'leave_room' }
  | { type: 'set_privacy'; isPrivate: boolean }
  | { type: 'start_game' }
  | { type: 'return_to_lobby' }
  | { type: 'kick_player'; playerId: string }
  | { type: 'add_bot' }
  | { type: 'set_bot_speed'; botSpeed: BotSpeed }
  | { type: 'chat'; text: string }
  | { type: 'action'; command: GameCommand }
  | { type: 'list_lobbies' };

export type ServerMessage =
  | { type: 'joined'; room: RoomSnapshot; playerId: string; token: string }
  | { type: 'snapshot'; room: RoomSnapshot }
  | { type: 'lobbies'; lobbies: PublicLobby[] }
  | { type: 'left' }
  | { type: 'error'; message: string };
