import { Activity, ArrowRight, BookOpen, Bot, Check, ChevronRight, CircleHelp, Crown, Focus, Globe, Hand, LayoutGrid, Lock, RotateCcw, Settings as SettingsIcon, ShieldCheck, Smartphone, Sparkles, Swords, Trophy, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionDialog, RentDialog, WildcardDialog } from './components/ActionDialog';
import { CardBack, CardView } from './components/CardView';
import { CardTransfer } from './components/CardTransfer';
import { OpponentCard } from './components/CardView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { SettingsDialog } from './components/SettingsDialog';
import { ActivityLog, CenterPile, PlayerSeat, PlayerTable } from './components/GameBoard';
import { InteractionDialog } from './components/InteractionDialog';
import { SoundButton } from './components/SoundButton';
import { sounds } from './audio';
import { createDeck, PLAYER_COLORS } from './game/constants';
import { completeSets, createGame } from './game/engine';
import { commandActor, executeCommand, type GameCommand } from './game/commands';
import { runBotStep } from './game/ai';
import { groupHand } from './game/hand';
import { loadLeaderboard, recordWin, type LeaderboardEntry } from './leaderboard';
import { BOT_SPEED_MS, loadSettings, saveSettings, type Settings } from './settings';
import { interactionRespondent } from './game/engine';
import type { GameState, PlayerSetup } from './game/types';
import { OnlineLobbyView } from './online/OnlineLobbyView';
import { useOnlineSession } from './online/useOnlineSession';

const BOT_NAMES = ['Maya', 'Leo', 'Nova', 'Sam'];
const previewDeck = createDeck();
const previewCards = {
  property: previewDeck.find((c) => c.kind === 'property' && c.colors.length === 1 && c.colors[0] === 'orange')!,
  money: previewDeck.find((c) => c.kind === 'money' && c.value === 10)!,
  wildcard: previewDeck.find((c) => c.kind === 'property' && c.colors.length > 1 && c.colors.length < 10)!,
  rent: previewDeck.find((c) => c.kind === 'rent' && c.colors.length === 10)!,
};

function Landing({ onStart, onOnline, leaderboard, onOpenLeaderboard, onOpenSettings }: {
  onStart: (setup: PlayerSetup[], passAndPlay: boolean) => void;
  onOnline: () => void;
  leaderboard: LeaderboardEntry[];
  onOpenLeaderboard: () => void;
  onOpenSettings: () => void;
}) {
  const [count, setCount] = useState(2);
  const [mode, setMode] = useState<'bots' | 'pass'>('bots');
  const [name, setName] = useState('');
  const start = () => {
    const playerName = name.trim();
    if (!playerName) return;
    const setups: PlayerSetup[] = mode === 'bots'
      ? [{ name: playerName, isBot: false }, ...BOT_NAMES.slice(0, count - 1).map((botName) => ({ name: botName, isBot: true }))]
      : [playerName, ...BOT_NAMES.slice(0, count - 1)].map((entry) => ({ name: entry, isBot: false }));
    onStart(setups, mode === 'pass');
  };
  return (
    <div className="landing-page">
      <div className="landing-orb orb-one" /><div className="landing-orb orb-two" />
      <header className="landing-header"><button className="brand brand-button"><span className="brand-mark"><Swords size={20} /></span><span>DEAL <b>HOUSE</b></span></button><span className="edition-label">MONOPOLY DEAL · DIGITAL EDITION</span><div className="landing-header-actions"><button className="icon-text-button landing-gear" onClick={onOpenSettings} aria-label="Settings"><SettingsIcon size={16} /></button><button className="landing-online-button" onClick={onOnline}><Globe size={17} /> Online lobby <ArrowRight size={15} /></button><SoundButton dark /></div></header>
      <main className="landing-main">
        <section className="hero-copy">
          <div className="hero-kicker"><Sparkles size={14} /> THE CARD GAME, REBUILT FOR YOUR TABLE</div>
          <h1>Build a set.<br /><em>Own the table.</em></h1>
          <p className="hero-description">Collect properties, charge the rent, and outwit your rivals. Three complete sets stand between you and victory.</p>
          <div className="hero-features"><span><Users size={16} /> 2–8 players</span><span><Smartphone size={16} /> Every screen</span><span><ShieldCheck size={16} /> No account</span></div>
          <div className="setup-panel">
            <div className="setup-panel-heading"><div><span className="eyebrow">PULL UP A CHAIR</span><h2>Who’s dealing?</h2></div><span className="local-badge">LOCAL PLAY</span></div>
            <label className="field-label" htmlFor="player-name">YOUR NAME</label>
            <input id="player-name" className="text-input" value={name} maxLength={14} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') start(); }} placeholder="Enter your name" aria-label="Your name" />
            <label className="field-label">PLAYERS</label>
            <div className="segmented-control player-count-control">{[2, 3, 4, 5, 6, 7, 8].map((number) => <button className={count === number ? 'segment-active' : ''} key={number} onClick={() => setCount(number)}>{number}</button>)}</div>
            <div className="mode-grid">
              <button className={`mode-card ${mode === 'bots' ? 'mode-selected' : ''}`} onClick={() => setMode('bots')}><Bot size={22} /><span><strong>Play the crew</strong><small>You against computer rivals</small></span>{mode === 'bots' && <Check size={17} />}</button>
              <button className={`mode-card ${mode === 'pass' ? 'mode-selected' : ''}`} onClick={() => setMode('pass')}><Users size={22} /><span><strong>Pass & play</strong><small>Share one device</small></span>{mode === 'pass' && <Check size={17} />}</button>
            </div>
            <button className="start-button" disabled={!name.trim()} onClick={start} title={!name.trim() ? 'Enter your name to start' : undefined}>Deal me in <ArrowRight size={20} /></button>
            <p className="setup-footnote">No downloads. No sign-up. Just the cards.</p>
          </div>
          <button className="leaderboard-open-button" onClick={onOpenLeaderboard}><Trophy size={16} /> Biggest wins {leaderboard.length ? `(${leaderboard.length})` : ''}</button>
        </section>
        <section className="hero-visual" aria-label="A fan of digital Monopoly Deal cards">
          <div className="visual-ring ring-one" /><div className="visual-ring ring-two" />
          <div className="card-fan">
            <div className="fan-card fan-property"><CardView card={previewCards.property} /></div>
            <div className="fan-card fan-wild"><CardView card={previewCards.wildcard} /></div>
            <div className="fan-card fan-money"><CardView card={previewCards.money} /></div>
            <div className="fan-card fan-rent"><CardView card={previewCards.rent} /></div>
          </div>
          <div className="floating-badge badge-sets"><Trophy size={19} /><span><strong>3 complete sets</strong><small>to take the deal</small></span></div>
          <div className="floating-badge badge-plays"><span>3</span><div><strong>plays per turn</strong><small>Make every card count</small></div></div>
          <div className="visual-caption"><span>ORIGINAL RULES. NEW LOOK.</span><i /></div>
        </section>
      </main>
      <footer className="landing-footer"><span>A fan-made digital card-table adaptation</span><span>Built for quick games and friendly rivalries</span></footer>
    </div>
  );
}

function RulesDialog({ onClose }: { onClose: () => void }) {
  return <div className="modal-backdrop rules-backdrop"><section className="rules-dialog" role="dialog" aria-modal="true" aria-label="How to play"><button className="dialog-close" onClick={onClose} aria-label="Close rules"><X size={20} /></button><span className="eyebrow">THE QUICK GUIDE</span><h2>How to play</h2><div className="rules-content">
    <div className="rule-goal"><Trophy size={22} /><div><strong>Your mission</strong><p>Be the first to complete three property sets on your table.</p></div></div>
    <h3>Your turn</h3><ol className="turn-guide"><li><b>1</b><span><strong>Draw two or five</strong><small>Draw two each turn, or five if you start with an empty hand.</small></span></li><li><b>2</b><span><strong>Play up to three</strong><small>Bank money, build properties, charge rent, or use action cards.</small></span></li><li><b>3</b><span><strong>End at seven</strong><small>Discard down to seven cards, then pass the turn.</small></span></li></ol>
    <h3>Know the table</h3><div className="rules-grid"><p><strong>Properties</strong>Join a color set. Two-color cards join either color; multicolor cards join any set.</p><p><strong>Rent</strong>Two-color rent charges every opponent; wild rent targets one player. Double before sending.</p><p><strong>Payments</strong>Pay from table cards only. Property paid goes to the creditor’s property area.</p><p><strong>Just Say No</strong>Cancel rent, debts, or steals. Another No can counter it. It uses no play.</p><p><strong>Buildings</strong>Add a House, then a Hotel, to a complete non-railroad, non-utility set.</p><p><strong>Steals</strong>Deal Breaker takes a full set; Sly Deal steals one; Forced Deal swaps one from an incomplete set.</p></div>
    <p className="rules-source">Aligned with Hasbro’s <a href="https://instructions.hasbro.com/api/download/G0351_en-us_monopoly-deal-card-game-quick-playing-family-card-game-for-2-5-players-ages-8.pdf" target="_blank" rel="noreferrer">official G0351 rule sheet</a> and the supplied <a href="https://monopolydealrules.com/index.php?page=play" target="_blank" rel="noreferrer">community rules guide</a>. Original visual adaptation; no official artwork.</p>
  </div></section></div>;
}

export default function App() {
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [onlineMode, setOnlineMode] = useState(false);
  const online = useOnlineSession();
  const game = onlineMode ? online.room?.game ?? null : localGame;
  const [setup, setSetup] = useState<PlayerSetup[]>([]);
  const [passAndPlay, setPassAndPlay] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [wildcardId, setWildcardId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [winnerDismissed, setWinnerDismissed] = useState(false);
  const [toast, setToast] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [tableLayout, setTableLayout] = useState<'arena' | 'focus'>(() => localStorage.getItem('deal-house-layout') === 'focus' ? 'focus' : 'arena');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [activityOpen, setActivityOpen] = useState(() => window.innerWidth > 1050);

  const viewPlayer = game ? onlineMode && online.playerId ? game.players.find((player) => player.id === online.playerId) : game.players[game.currentPlayer] : undefined;
  const humanCount = localGame?.players.filter((p) => !p.isBot).length ?? 0;
  const selectedCard = useMemo(() => viewPlayer && selectedCardId ? viewPlayer.hand.find((c) => c.id === selectedCardId) : undefined, [viewPlayer, selectedCardId]);
  // The engine keeps the hand in draw order; group similar cards together for display.
  const displayHand = useMemo(() => groupHand(viewPlayer?.hand ?? []), [viewPlayer?.hand]);
  const wildcardCard = viewPlayer && wildcardId ? viewPlayer.properties.flatMap((set) => set.cards).find((card) => card.id === wildcardId) : undefined;

  useEffect(() => {
    const unlock = () => sounds.unlock();
    document.addEventListener('pointerdown', unlock);
    return () => document.removeEventListener('pointerdown', unlock);
  }, []);

  const lastSound = useRef('');
  useEffect(() => {
    if (!game?.lastEvent || lastSound.current === game.lastEvent) return;
    lastSound.current = game.lastEvent;
    setActionNotice(game.lastEvent);
    if (game.winnerId) sounds.play('win');
    else if (/paid|charges|collects|banked/i.test(game.lastEvent)) sounds.play('coin');
    else if (/Just Say No/i.test(game.lastEvent)) sounds.play('error');
    else if (/turn begins|draw two|draw five/i.test(game.lastEvent)) sounds.play('turn');
    else sounds.play('card');
  }, [game?.lastEvent, game?.winnerId]);

  useEffect(() => {
    if (!actionNotice) return;
    const timer = window.setTimeout(() => setActionNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    setSelectedCardId(null);
    setWildcardId(null);
    if (onlineMode || !localGame) return;
    if (!localGame.winnerId && !localGame.players[localGame.currentPlayer].isBot && humanCount > 1 && localGame.phase === 'draw' && !localGame.interaction) setHandoff(true);
  }, [localGame?.currentPlayer, localGame?.winnerId, humanCount, onlineMode]);

  // Keep a local record of the biggest wins.
  useEffect(() => {
    if (!game?.winnerId) return;
    setLeaderboard(recordWin(game));
  }, [game?.winnerId]);

  // The winner overlay is dismissed per client; a fresh game clears it again.
  useEffect(() => {
    if (!game?.winnerId) setWinnerDismissed(false);
  }, [game?.winnerId]);

  useEffect(() => {
    if (onlineMode || !localGame || localGame.phase === 'gameover' || handoff) return;
    const interaction = localGame.interaction;
    const respondent = interaction ? localGame.players.find((p) => p.id === interactionRespondent(localGame)) : undefined;
    const debtor = interaction?.type === 'payment' ? localGame.players.find((p) => p.id === interaction.debtorId) : undefined;
    const rentBot = localGame.rentProposal && localGame.players[localGame.currentPlayer].isBot;
    const shouldRun = rentBot || respondent?.isBot || debtor?.isBot || localGame.players[localGame.currentPlayer].isBot;
    if (!shouldRun) return;
    const timer = window.setTimeout(() => {
      setLocalGame((previous) => {
        if (!previous) return previous;
        try {
          return runBotStep(previous, settings.difficulty) ?? previous;
        } catch (error) {
          console.error('Computer turn failed', error);
          return { ...previous, lastEvent: 'The computer could not complete that move. Please start a new round.' };
        }
      });
    }, BOT_SPEED_MS[settings.botSpeed]);
    return () => window.clearTimeout(timer);
  }, [localGame, handoff, onlineMode, settings.botSpeed, settings.difficulty]);

  const startGame = (newSetup: PlayerSetup[], pass: boolean) => {
    try {
      setLocalGame(createGame(newSetup));
      setSetup(newSetup);
      setPassAndPlay(pass);
      setHandoff(pass);
      setSelectedCardId(null);
      setWildcardId(null);
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not start the game.');
    }
  };

  const act = (command: GameCommand) => {
    if (!game) return false;
    if (onlineMode) {
      const sent = online.action(command);
      if (sent) {
        setSelectedCardId(null);
        setWildcardId(null);
      }
      return sent;
    }
    try {
      const next = executeCommand(localGame!, command, commandActor(localGame!, command));
      setLocalGame(next);
      setSelectedCardId(null);
      setWildcardId(null);
      if (next.phase === 'gameover') setHandoff(false);
      return true;
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'That move could not be completed.');
      return false;
    }
  };

  const updateSettings = (next: Settings) => { setSettings(next); saveSettings(next); };

  const chooseLayout = (layout: 'arena' | 'focus') => {
    setTableLayout(layout);
    setActivityOpen(layout === 'arena' && window.innerWidth > 1050);
    localStorage.setItem('deal-house-layout', layout);
    sounds.play('click');
  };

  const leaveTable = () => {
    if (onlineMode) {
      online.leaveRoom();
      setOnlineMode(false);
      online.disconnect();
      return;
    }
    {
      setLocalGame(null);
      setWildcardId(null);
      setHandoff(false);
      setRulesOpen(false);
      setWinnerDismissed(false);
    }
  };

  const restart = () => {
    if (game?.winnerId) { leaveTable(); return; }
    setConfirmNewGame(true);
  };

  if (!game) return onlineMode
    ? <OnlineLobbyView session={online} onExit={() => { online.disconnect(); setOnlineMode(false); }} />
    : <><Landing onStart={startGame} onOnline={() => { setOnlineMode(true); online.connect(false); }} leaderboard={leaderboard} onOpenLeaderboard={() => setLeaderboardOpen(true)} onOpenSettings={() => setSettingsOpen(true)} />{rulesOpen && <RulesDialog onClose={() => setRulesOpen(false)} />}{settingsOpen && <SettingsDialog settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />}{leaderboardOpen && <div className="modal-backdrop"><section className="interaction-dialog leaderboard-dialog" role="dialog" aria-modal="true" aria-label="Leaderboard"><button className="dialog-close" onClick={() => setLeaderboardOpen(false)} aria-label="Close leaderboard"><X size={20} /></button><LeaderboardPanel entries={leaderboard} limit={10} title="BIGGEST WINS" /></section></div>}</>;

  const player = viewPlayer!;
  const turnPlayer = game.players[game.currentPlayer];
  const isMyTurn = onlineMode ? player.id === turnPlayer.id : true;
  const opponents = game.players.filter((opponent) => opponent.id !== player.id);
  const handRevealed = onlineMode || (!player.isBot && !handoff);
  const canPlay = handRevealed && isMyTurn && game.phase === 'action' && !game.interaction && !game.rentProposal;
  const phaseText = game.phase === 'draw' ? 'Draw two cards' : game.phase === 'discard' ? 'Discard to seven' : game.phase === 'action' ? 'Make your plays' : 'Game complete';

  return (
    <div className={`game-screen layout-${tableLayout} ${activityOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <header className="game-header">
        <button className="brand brand-button" onClick={restart} aria-label="Return to setup"><span className="brand-mark"><Swords size={19} /></span><span>DEAL <b>HOUSE</b></span></button>
        <div className="game-round"><span>ROUND {game.turn}</span><i /><strong>{turnPlayer.name}</strong><span>{phaseText}</span>{onlineMode && online.room && <span className="online-room-chip"><Lock size={11} /> {online.room.code}</span>}</div>
        <div className="header-actions"><div className="layout-switch" role="group" aria-label="Table layout"><button className={tableLayout === 'arena' ? 'layout-active' : ''} aria-pressed={tableLayout === 'arena'} onClick={() => chooseLayout('arena')} title="Arena layout"><LayoutGrid size={15} /><span>Arena</span></button><button className={tableLayout === 'focus' ? 'layout-active' : ''} aria-pressed={tableLayout === 'focus'} onClick={() => chooseLayout('focus')} title="Focus layout"><Focus size={15} /><span>Focus</span></button></div><button className={`icon-text-button ${activityOpen ? 'layout-active' : ''}`} aria-pressed={activityOpen} onClick={() => setActivityOpen((open) => !open)}><Activity size={16} /><span>Activity</span></button><SoundButton dark />{onlineMode && online.room && online.room.hostId === online.playerId && <button className="icon-text-button" onClick={() => online.setPrivacy(!online.room?.isPrivate)}>{online.room.isPrivate ? <Lock size={16} /> : <Globe size={16} />}<span>{online.room.isPrivate ? 'Private' : 'Public'}</span></button>}<button className="icon-text-button" onClick={() => setSettingsOpen(true)} aria-label="Settings"><SettingsIcon size={16} /><span>Settings</span></button><button className="icon-text-button" onClick={() => setRulesOpen(true)}><BookOpen size={17} /><span>Rules</span></button><button className="icon-text-button" onClick={restart} aria-label="New game"><RotateCcw size={17} /><span>New game</span></button></div>
      </header>
      {actionNotice && !game.winnerId && <div className="action-notice" role="status" aria-live="polite" aria-atomic="true" key={game.lastEvent}><span>{actionNotice}</span></div>}
      <CardTransfer game={game} />

      <main className="game-layout">
        <div className="table-column">
          <div className="opponents-grid">{opponents.map((opponent) => <PlayerSeat key={opponent.id} player={opponent} index={game.players.indexOf(opponent)} active={opponent.id === turnPlayer.id} />)}</div>
          <div className="table-center-row"><PlayerTable player={player} index={game.players.indexOf(player)} ownedByViewer={onlineMode || !player.isBot} onWildcardSelect={handRevealed && isMyTurn && game.phase === 'action' && !game.interaction ? (card) => setWildcardId(card.id) : undefined} /><CenterPile game={game} /></div>
        </div>
        <aside className="game-sidebar">
          <section className="turn-panel">
            <div className="turn-panel-top"><span className="eyebrow">ROUND {game.turn}</span><span className={`turn-phase phase-${game.phase}`}>{game.phase === 'draw' ? 'DRAW' : game.phase === 'discard' ? 'DISCARD' : game.phase === 'action' ? 'PLAY' : 'FINAL'}</span></div>
            <h2>{game.interaction ? 'Hold that thought…' : onlineMode && !isMyTurn ? `${turnPlayer.name} is thinking` : game.phase === 'draw' ? `${player.name}, take ${player.hand.length === 0 ? 'five' : 'two'}` : game.phase === 'discard' ? 'Trim your hand' : player.isBot ? `${player.name} is thinking` : 'Your next move'}</h2>
            <p>{game.lastEvent}</p>
            <div className="play-pips"><span>PLAYS</span>{[0, 1, 2].map((index) => <i key={index} className={index < game.playsUsed ? 'play-used' : ''} />)}<b>{3 - game.playsUsed} left</b></div>
            {game.phase === 'draw' && isMyTurn && !player.isBot && handRevealed && <button className="primary-button full-button" onClick={() => act({ type: 'draw_turn' })}><Hand size={18} /> Draw {player.hand.length === 0 ? 5 : 2} cards</button>}
            {game.phase === 'action' && isMyTurn && !player.isBot && !game.interaction && !game.rentProposal && <button className="secondary-button full-button end-turn-button" onClick={() => act({ type: 'end_turn' })}>End turn <ChevronRight size={17} /></button>}
          </section>
          <ActivityLog game={game} />
        </aside>
      </main>

      <section className={`hand-dock ${player.isBot ? 'bot-hand-dock' : ''}`}>
        <div className="hand-dock-heading"><div><span className="eyebrow">{player.isBot ? 'OPPONENT HAND' : isMyTurn ? 'YOUR HAND · YOUR TURN' : 'YOUR HAND'}</span><strong>{player.hand.length} cards</strong></div>{!player.isBot && <span className="hand-hint">{game.phase === 'discard' ? 'Select cards to discard' : 'Select a card to see what you can do'}</span>}</div>
        <div className={`hand-cards ${player.hand.length >= 6 ? 'hand-dense' : ''}`}>
          {player.isBot ? player.hand.map((card, index) => settings.revealOpponentHands
              ? <OpponentCard key={card.id} card={card} style={{ '--card-index': index } as React.CSSProperties} />
              : <CardBack key={card.id} style={{ '--card-index': index } as React.CSSProperties} />) : handRevealed ? displayHand.map((card, index) => <CardView key={card.id} card={card} className="hand-card-deal" style={{ '--card-index': index } as React.CSSProperties} selected={selectedCardId === card.id} disabled={!canPlay && game.phase !== 'discard'} onClick={() => { if (game.phase === 'discard') act({ type: 'discard', cardId: card.id }); else if (canPlay) setSelectedCardId(selectedCardId === card.id ? null : card.id); }} />) : <div className="hand-covered"><CardBack /><CardBack /><CardBack /><span>Hand hidden for the next player</span></div>}
        </div>
        {handRevealed && game.phase === 'discard' && <div className="discard-counter">Discard {player.hand.length - 7} more card{player.hand.length - 7 === 1 ? '' : 's'}</div>}
      </section>

      {wildcardCard && <WildcardDialog game={game} card={wildcardCard} onAction={act} onClose={() => setWildcardId(null)} />}
      {selectedCard && !game.interaction && !game.rentProposal && <ActionDialog key={selectedCard.id} game={game} card={selectedCard} onAction={act} onClose={() => setSelectedCardId(null)} />}
      {game.rentProposal && isMyTurn && <RentDialog key={`${game.rentProposal.rentCardId}-${game.rentProposal.doubleCardId ?? 'single'}`} game={game} onAction={act} onClose={() => setSelectedCardId(null)} />}
      {game.rentProposal && !isMyTurn && <div className="modal-backdrop"><section className="interaction-dialog"><span className="eyebrow">RENT IN PROGRESS</span><div className="payment-icon"><Hand size={28} /></div><h2>{turnPlayer.name} is preparing a rent demand</h2><p className="action-help">You’ll be able to pay or play Just Say No when the demand arrives.</p></section></div>}
      {game.interaction && <InteractionDialog key={`${game.interaction.description}-${game.interaction.noCount}-${game.interaction.type === 'payment' ? `${game.interaction.debtorId}:${game.interaction.creditorId}:${game.interaction.amount}:${game.interaction.source}` : game.interaction.type}`} game={game} onAction={act} onlineViewerId={onlineMode ? online.playerId ?? undefined : undefined} />}
      {handoff && !game.winnerId && <div className="handoff-overlay"><section className="handoff-dialog"><span className="handoff-icon"><Hand size={29} /></span><span className="eyebrow">PASS & PLAY</span><h2>Pass to {player.name}</h2><p>Keep the hand hidden until the device reaches its next owner.</p><button className="primary-button" onClick={() => setHandoff(false)}>Reveal my hand <ArrowRight size={18} /></button><span className="privacy-note"><ShieldCheck size={14} /> {humanCount} local players · hands stay private</span></section></div>}
      {onlineMode && game.winnerId && winnerDismissed && <div className="rematch-waiting" role="status">Waiting for the host to deal the next round…</div>}
      {game.winnerId && !winnerDismissed && <div className="modal-backdrop winner-backdrop"><div className="confetti">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--confetti': index } as React.CSSProperties} />)}</div><section className="winner-dialog"><span className="winner-trophy"><Trophy size={38} /></span><span className="eyebrow">THREE SETS. ONE CHAMPION.</span><h2>{game.players.find((p) => p.id === game.winnerId)?.name} wins!</h2><p>A brilliant bit of deal-making. The table is yours.</p><LeaderboardPanel entries={leaderboard} limit={3} title="BIGGEST WINS" /><div className="winner-stats">{game.players.map((p) => <div className={`winner-stat-row ${p.id === game.winnerId ? 'winner-stat-win' : ''}`} key={p.id}><b style={{ background: PLAYER_COLORS[game.players.indexOf(p)] }} /><strong>{p.name}</strong><span>{completeSets(p)} sets · {p.properties.reduce((sum, set) => sum + set.cards.length, 0)} properties · ${p.bank.reduce((sum, card) => sum + card.value, 0)}M bank</span>{p.id === game.winnerId && <Crown size={14} />}</div>)}</div>
        {onlineMode
          ? (online.room?.hostId === online.playerId
            ? <>
                <button className="primary-button" onClick={() => online.rematch()}>Play another round <RotateCcw size={17} /></button>
                <button className="text-button" onClick={() => online.returnToLobby()}>Back to the lobby</button>
              </>
            : <>
                <button className="primary-button" onClick={() => setWinnerDismissed(true)}>Wait for the next round <RotateCcw size={17} /></button>
                <button className="text-button" onClick={() => online.leaveRoom()}>Leave table</button>
              </>)
          : <>
              <button className="primary-button" onClick={() => startGame(setup, passAndPlay)}>Play another round <RotateCcw size={17} /></button>
              <button className="text-button" onClick={() => setLocalGame(null)}>Change players</button>
            </>}
      </section></div>}
      {rulesOpen && <RulesDialog onClose={() => setRulesOpen(false)} />}
      {settingsOpen && <SettingsDialog settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />}
      {confirmNewGame && <ConfirmDialog title="Start a new game?" message="This table will be cleared and you will return to the setup screen." confirmLabel="Start new game" onConfirm={() => { setConfirmNewGame(false); leaveTable(); }} onCancel={() => setConfirmNewGame(false)} />}
      {(toast || online.error) && <div className="toast"><CircleHelp size={17} />{toast || online.error}</div>}
    </div>
  );
}
