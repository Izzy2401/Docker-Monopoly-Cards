import { ArrowLeft, Bot, Copy, Crown, Globe, Lock, LogOut, MessageCircle, Play, RefreshCw, Send, Users, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { OnlineSession } from './useOnlineSession';
import { SoundButton } from '../components/SoundButton';
import { BOT_SPEEDS, BOT_SPEED_LABEL } from '../settings';
import { sounds } from '../audio';

export function OnlineLobbyView({ session, onExit }: { session: OnlineSession; onExit: () => void }) {
  const [name, setName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const { room, playerId } = session;
  const isHost = room?.hostId === playerId;
  const canStart = !!room && isHost && room.players.length >= 2 && room.players.every((player) => player.connected);
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem('deal-house-online-session') || 'null'); } catch { return null; } }, []);

  useEffect(() => { localStorage.setItem('deal-house-name', name); }, [name]);
  useEffect(() => {
    if (!room) return;
    const timer = window.setTimeout(() => setMessage(''), 100);
    return () => window.clearTimeout(timer);
  }, [room?.code]);

  const copyCode = async () => {
    if (!room) return;
    try { await navigator.clipboard.writeText(room.code); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  };
  const playerName = name.trim();
  const tableName = roomName.trim();
  const create = () => { if (!playerName || !tableName) return; session.createRoom(playerName, tableName, isPrivate); };
  const join = () => { if (!playerName) return; session.joinRoom(code, playerName); };

  return (
    <div className="online-page">
      <header className="landing-header online-header"><button className="brand brand-button" onClick={onExit}><span className="brand-mark"><Users size={19} /></span><span>DEAL <b>HOUSE</b></span></button><span className="online-mode-label"><Globe size={14} /> ONLINE TABLES</span><div className="landing-header-actions"><button className="icon-text-button online-exit" onClick={onExit}><ArrowLeft size={16} /> Local play</button><SoundButton dark /></div></header>
      {!session.connected && <div className="connection-banner"><WifiOff size={15} /><span>Connection interrupted. Your seat is held for two minutes.</span><button onClick={session.reconnect}>Reconnect</button></div>}
      {!room ? (
        <main className="online-main">
          <section className="online-welcome"><span className="hero-kicker"><Globe size={14} /> PLAY ANYWHERE · ANY DEVICE</span><h1>The table is <em>open.</em></h1><p>Host a private game for friends or find a public table. No accounts, no downloads—just share a code and deal.</p>
            {saved && <button className="secondary-button rejoin-button" onClick={session.reconnect}>Rejoin my last table</button>}
            <div className="online-assurances"><span><Users size={15} /> 2–8 players</span><span><Lock size={15} /> Private codes</span><span><Wifi size={15} /> Live rooms</span></div>
          </section>
          <section className="online-setup">
            <div className="online-form-card"><span className="eyebrow">HOST A TABLE</span><h2>Your game, your guest list</h2><label className="field-label">YOUR NAME</label><input className="text-input" value={name} maxLength={18} onChange={(event) => setName(event.target.value)} placeholder="Enter your name" aria-label="Your name" /><label className="field-label">TABLE NAME</label><input className="text-input" value={roomName} maxLength={28} onChange={(event) => setRoomName(event.target.value)} placeholder="Name your table" aria-label="Table name" /><div className="privacy-switch"><button className={!isPrivate ? 'privacy-selected' : ''} onClick={() => setIsPrivate(false)}><Globe size={18} /><span><strong>Public</strong><small>Appear in the lobby</small></span></button><button className={isPrivate ? 'privacy-selected' : ''} onClick={() => setIsPrivate(true)}><Lock size={18} /><span><strong>Private</strong><small>Invite by code only</small></span></button></div><button className="start-button" disabled={!playerName || !tableName} title={!playerName ? 'Enter your name' : !tableName ? 'Name your table' : undefined} onClick={create}><Play size={17} /> Create table</button><div className="join-divider"><span>OR JOIN WITH A CODE</span></div><div className="join-code-row"><input className="text-input room-code-input" value={code} maxLength={6} placeholder="ABC123" onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} onKeyDown={(event) => { if (event.key === 'Enter' && code.length >= 4 && playerName) join(); }} /><button className="primary-button" disabled={code.length < 4 || !playerName} title={!playerName ? 'Enter your name first' : undefined} onClick={join}>Join <ArrowLeft size={15} style={{ transform: 'rotate(180deg)' }} /></button></div></div>
          </section>
          <section className="lobby-browser"><div className="lobby-browser-heading"><div><span className="eyebrow">PUBLIC LOBBY</span><h2>Tables open near you</h2></div><button className="icon-text-button" aria-label="Refresh lobbies" onClick={session.refreshLobbies}><RefreshCw size={16} /></button></div><div className="lobby-list">{session.lobbies.length ? session.lobbies.map((lobby) => <article className="lobby-item" key={lobby.code}><div className="lobby-item-icon"><Users size={20} /></div><div className="lobby-item-info"><strong>{lobby.name}</strong><span>Host: {lobby.hostName}</span></div><span className={`lobby-status status-${lobby.status}`}>{lobby.status === 'waiting' ? 'Waiting' : 'In game'}</span><span className="lobby-player-count"><Users size={13} /> {lobby.players}/8{lobby.bots ? ` · ${lobby.bots} bot${lobby.bots > 1 ? 's' : ''}` : ''}</span><button className="primary-button" disabled={lobby.status !== 'waiting' || lobby.players >= 8 || !playerName} title={!playerName ? 'Enter your name first' : undefined} onClick={() => session.joinRoom(lobby.code, playerName)}>Join</button></article>) : <div className="lobby-empty"><Globe size={27} /><strong>No public tables right now</strong><span>Create one and it will appear here instantly.</span></div>}</div></section>
        </main>
      ) : room.status === 'waiting' ? (
        <main className="online-main room-main"><section className="online-welcome room-welcome"><span className="hero-kicker">{room.isPrivate ? <Lock size={14} /> : <Globe size={14} />} {room.isPrivate ? 'PRIVATE TABLE' : 'PUBLIC TABLE'}</span><h1>{room.name}</h1><p>{isHost ? 'Invite your rivals, then start when everyone is seated.' : `Waiting for ${room.players.find((player) => player.id === room.hostId)?.name} to deal the cards.`}</p><div className="room-code-card"><span>ROOM CODE</span><strong>{room.code}</strong><button onClick={copyCode} aria-label="Copy room code"><Copy size={16} />{copied ? 'Copied!' : 'Copy'}</button></div><div className="room-privacy-controls"><span>Visibility</span><div className="privacy-mini-switch"><button className={!room.isPrivate ? 'privacy-selected' : ''} disabled={!isHost} onClick={() => session.setPrivacy(false)}><Globe size={14} /> Public</button><button className={room.isPrivate ? 'privacy-selected' : ''} disabled={!isHost} onClick={() => session.setPrivacy(true)}><Lock size={14} /> Private</button></div>{!isHost && <small>Host controls visibility</small>}</div></section>
          <section className="online-setup room-seats-panel"><div className="online-form-card"><div className="room-seats-heading"><span className="eyebrow">AT THE TABLE</span><span>{room.players.length}/8 seated</span></div><div className="room-player-list">{room.players.map((player, index) => <div className={`room-player ${!player.connected ? 'player-disconnected' : ''}`} key={player.id}><span className={`room-avatar avatar-${index}`}>{player.name.charAt(0).toUpperCase()}</span><div><strong>{player.name}{player.id === playerId ? ' (you)' : ''}</strong><span>{player.isBot ? `Bot · ${player.difficulty ?? 'normal'}` : player.connected ? player.isHost ? 'Host · ready' : 'Ready to play' : 'Reconnecting…'}</span></div>{player.isHost && <Crown size={16} />}{player.isBot && <span className="room-bot-tag">BOT</span>}{isHost && player.id !== playerId && <button className="kick-button" onClick={() => session.kickPlayer(player.id)} aria-label={`Remove ${player.name}`}>×</button>}</div>)}{Array.from({ length: 8 - room.players.length }, (_, index) => <div className="room-player room-player-empty" key={`empty-${index}`}><span className="room-avatar">+</span><div><strong>Open seat</strong><span>Share the room code to invite</span></div></div>)}</div>{isHost && <div className="room-bot-controls"><button className="secondary-button" disabled={room.players.length >= 8} title={room.players.length >= 8 ? 'The table is full' : undefined} onClick={session.addBot}><Bot size={16} /> Add bot</button><div className="bot-speed-switch"><span>Bot speed</span><div>{BOT_SPEEDS.map((speed) => <button key={speed} className={room.botSpeed === speed ? 'privacy-selected' : ''} aria-pressed={room.botSpeed === speed} onClick={() => session.setBotSpeed(speed)}>{BOT_SPEED_LABEL[speed]}</button>)}</div></div></div>}{isHost && <button className="start-button" disabled={!canStart} onClick={session.startGame}><Play size={17} /> Start game</button>}<button className="secondary-button full-button leave-room-button" onClick={session.leaveRoom}><LogOut size={16} /> Leave table</button></div></section>
          <section className="room-chat"><div className="lobby-browser-heading"><div><span className="eyebrow">TABLE CHAT</span><h2>Say hello</h2></div><MessageCircle size={18} /></div><div className="chat-messages">{room.chat.length ? room.chat.map((entry) => <div className={`chat-message ${entry.playerId === playerId ? 'chat-message-own' : ''}`} key={entry.id}><span>{entry.name}</span><p>{entry.text}</p></div>) : <p className="chat-empty">No messages yet. Break the ice before the cards arrive.</p>}</div><form className="chat-form" onSubmit={(event) => { event.preventDefault(); if (message.trim()) { session.chat(message); sounds.play('chat'); setMessage(''); } }}><input className="text-input" value={message} maxLength={240} placeholder="Message the table…" onChange={(event) => setMessage(event.target.value)} /><button className="primary-button" aria-label="Send message"><Send size={16} /></button></form></section>
        </main>
      ) : null}
      {session.error && <div className="toast online-toast">{session.error}</div>}
    </div>
  );
}
