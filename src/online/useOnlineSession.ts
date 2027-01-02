import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameCommand } from '../game/commands';
import type { BotSpeed } from '../settings';
import type { ClientMessage, PublicLobby, RoomSnapshot, ServerMessage } from './protocol';

const STORAGE_KEY = 'deal-house-online-session';

interface SavedSession {
  code: string;
  playerId: string;
  token: string;
}

function readSaved(): SavedSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as SavedSession | null;
    return value?.code && value.playerId && value.token ? value : null;
  } catch { return null; }
}

export function useOnlineSession() {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [lobbies, setLobbies] = useState<PublicLobby[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const socketRef = useRef<WebSocket | null>(null);

  const send = useCallback((message: ClientMessage) => {
    const current = socketRef.current;
    if (!current || current.readyState !== WebSocket.OPEN) {
      setError('The game connection is not open. Reconnect and try again.');
      return false;
    }
    current.send(JSON.stringify(message));
    return true;
  }, []);

  const connect = useCallback((resume = false) => {
    const saved = readSaved();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const next = new WebSocket(`${protocol}//${window.location.host}/ws`);
    socketRef.current = next;
    setConnected(false);
    next.onopen = () => {
      setConnected(true);
      if (resume && saved) send({ type: 'reconnect', ...saved });
      else send({ type: 'list_lobbies' });
    };
    next.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.type === 'joined') {
          setRoom(message.room);
          setPlayerId(message.playerId);
          setToken(message.token);
          setConnected(true);
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ code: message.room.code, playerId: message.playerId, token: message.token }));
          send({ type: 'list_lobbies' });
        } else if (message.type === 'snapshot') {
          setRoom(message.room);
          setConnected(true);
        } else if (message.type === 'lobbies') {
          setLobbies(message.lobbies);
        } else if (message.type === 'left') {
          setRoom(null);
          setPlayerId(null);
          setToken(null);
          localStorage.removeItem(STORAGE_KEY);
          send({ type: 'list_lobbies' });
        } else if (message.type === 'error') {
          setError(message.message);
        }
      } catch {
        setError('The server sent an invalid message.');
      }
    };
    next.onclose = () => {
      setConnected(false);
      if (socketRef.current === next) socketRef.current = null;
    };
    next.onerror = () => setError('Could not reach the game server.');
    setSocket(next);
  }, [send]);

  const disconnect = useCallback(() => {
    socketRef.current?.close();
    socketRef.current = null;
    setSocket(null);
    setRoom(null);
    setPlayerId(null);
    setToken(null);
    setConnected(false);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const refreshLobbies = useCallback(() => {
    fetch('/api/lobbies', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Lobby refresh failed')))
      .then((data: { lobbies: PublicLobby[] }) => setLobbies(data.lobbies))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!socket) return;
    refreshLobbies();
    const timer = window.setInterval(refreshLobbies, 5000);
    return () => window.clearInterval(timer);
  }, [socket, refreshLobbies]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(''), 4000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const createRoom = (hostName: string, roomName: string, isPrivate: boolean) => send({ type: 'create_room', hostName, roomName, isPrivate });
  const joinRoom = (code: string, name: string) => send({ type: 'join_room', code, name });
  const leaveRoom = () => send({ type: 'leave_room' });
  const setPrivacy = (isPrivate: boolean) => send({ type: 'set_privacy', isPrivate });
  const startGame = () => send({ type: 'start_game' });
  const returnToLobby = () => send({ type: 'return_to_lobby' });
  // Deal a fresh game to the same table: the server needs the room back in
  // `waiting` before it will accept a new game, and both messages travel the
  // same socket in order.
  const rematch = () => send({ type: 'return_to_lobby' }) && send({ type: 'start_game' });
  const kickPlayer = (id: string) => send({ type: 'kick_player', playerId: id });
  const addBot = () => send({ type: 'add_bot' });
  const setBotSpeed = (botSpeed: BotSpeed) => send({ type: 'set_bot_speed', botSpeed });
  const chat = (text: string) => send({ type: 'chat', text });
  const action = (command: GameCommand) => send({ type: 'action', command });
  const reconnect = () => connect(true);

  return {
    socket, room, playerId, token, lobbies, connected, error,
    connect, disconnect, refreshLobbies, createRoom, joinRoom, leaveRoom, setPrivacy,
    startGame, returnToLobby, rematch, kickPlayer, addBot, setBotSpeed, chat, action, reconnect,
  };
}

export type OnlineSession = ReturnType<typeof useOnlineSession>;
