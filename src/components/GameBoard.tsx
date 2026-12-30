import { Crown, Layers3 } from 'lucide-react';
import { Avatar, BankDisplay, CardBack, CardView, EmptyProperties, PropertyGroup } from './CardView';
import { bankTotal, completeSets } from '../game/engine';
import { PROPERTIES } from '../game/constants';
import type { Card, GameState, Player } from '../game/types';

export function PlayerSeat({ player, index, active }: { player: Player; index: number; active: boolean }) {
  return (
    <section className={`player-seat ${active ? 'player-seat-active' : ''}`}>
      <div className="player-seat-header">
        <Avatar name={player.name} index={index} active={active} />
        <div><strong>{player.name}</strong><span>{player.isBot ? 'Computer player' : active ? 'Your turn' : 'Waiting'}</span></div>
        {active && <span className="turn-indicator"><Crown size={12} /> TURN</span>}
      </div>
      <div className="player-stats"><span className="opponent-kicker">OPPONENT</span><span><Layers3 size={12} /> {player.hand.length} in hand</span><span><Crown size={12} /> {completeSets(player)}/3 sets</span></div>
      <div className="seat-properties">
        {player.properties.length ? player.properties.map((set) => <PropertyGroup key={set.color} color={set.color} cards={set.cards} house={set.house} hotel={set.hotel} compact />) : <EmptyProperties />}
      </div>
      <BankDisplay cards={player.bank} total={bankTotal(player)} />
    </section>
  );
}

export function PlayerTable({ player, index, onWildcardSelect, ownedByViewer = true }: { player: Player; index: number; onWildcardSelect?: (card: Card) => void; ownedByViewer?: boolean }) {
  return (
    <section className="player-table">
      <div className="player-table-heading">
        <Avatar name={player.name} index={index} active />
        <div><span className="eyebrow">{ownedByViewer ? 'YOUR PROPERTIES' : 'CURRENT PLAYER · PROPERTIES'}</span><h2>{player.name}’s empire</h2></div>
        <div className="set-score"><strong>{completeSets(player)}</strong><span>/ 3<br />sets</span></div>
      </div>
      {player.properties.some((set) => set.cards.some((card) => card.colors.length > 1)) && <p className="wildcard-hint">Tip: select a W card to move it between sets this turn.</p>}
      <div className="table-property-grid">
        {player.properties.length ? player.properties.map((set) => <PropertyGroup key={set.color} color={set.color} cards={set.cards} house={set.house} hotel={set.hotel} onCardClick={onWildcardSelect} />) : (
          <div className="table-empty"><div className="table-empty-icon"><Layers3 size={25} /></div><strong>Your property portfolio starts here</strong><span>Select a property card in your hand and build your first set.</span></div>
        )}
      </div>
      <BankDisplay cards={player.bank} total={bankTotal(player)} />
    </section>
  );
}

/** Public table information shown inside the demand dialog so the respondent can decide. */
export function TableSnapshot({ game, highlightId }: { game: GameState; highlightId?: string }) {
  return (
    <div className="table-snapshot">
      <span className="eyebrow">TABLE SNAPSHOT</span>
      <div className="snapshot-row">
        {game.players.map((p) => (
          <div className={`snapshot-player ${p.id === highlightId ? 'snapshot-you' : ''}`} key={p.id}>
            <div className="snapshot-head"><strong>{p.name}</strong><span>{p.hand.length} cards</span></div>
            <div className="snapshot-stats">${bankTotal(p)}M bank · {completeSets(p)}/3 sets</div>
            <div className="snapshot-sets">
              {p.properties.length ? p.properties.map((set) => (
                <span className="snapshot-set" key={set.color}>
                  <i style={{ background: PROPERTIES[set.color].color }} />
                  {PROPERTIES[set.color].name} {set.cards.length}/{PROPERTIES[set.color].size}
                  {set.house ? ' · House' : ''}{set.hotel ? ' · Hotel' : ''}
                </span>
              )) : <span className="snapshot-empty">No properties</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CenterPile({ game }: { game: GameState }) {
  const topDiscard = game.discard[game.discard.length - 1];
  return (
    <div className="center-pile">
      <div className="pile-column"><span>DRAW</span><CardBack deck count={game.deck.length} /></div>
      <div className="pile-column"><span>DISCARD</span>{topDiscard ? <CardView card={topDiscard} small className="discard-arrive" /> : <div className="discard-placeholder">Empty</div>}</div>
    </div>
  );
}

export function ActivityLog({ game }: { game: GameState }) {
  return (
    <div className="activity-log">
      <div className="panel-heading"><span>TABLE TALK</span><i /></div>
      <div className="log-entries">
        {[...game.log].reverse().slice(0, 12).map((entry) => <div className={`log-entry log-${entry.tone ?? 'neutral'}`} key={entry.id}><i /><span>{entry.text}</span></div>)}
      </div>
    </div>
  );
}
