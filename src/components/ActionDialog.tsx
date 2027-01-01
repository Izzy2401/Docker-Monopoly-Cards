import { Banknote, Check, ChevronRight, HandCoins, X } from 'lucide-react';
import { useState } from 'react';
import { ACTION_INFO, PROPERTIES } from '../game/constants';
import { rentAmount } from '../game/engine';
import type { GameCommand } from '../game/commands';
import type { Card, GameState, Player, PropertyColor } from '../game/types';
import { CardView } from './CardView';

type ActionRunner = (command: GameCommand) => boolean;
type Target = { player: Player; color: PropertyColor; card: Card };

export function ActionDialog({ game, card, onAction, onClose }: { game: GameState; card: Card; onAction: ActionRunner; onClose: () => void }) {
  const player = game.players[game.currentPlayer];
  const opponents = game.players.filter((p) => p.id !== player.id);
  const [rentColor, setRentColor] = useState<PropertyColor | undefined>(() => player.properties.find((s) => card.colors.includes(s.color) && s.cards.length)?.color);
  const [rentTarget, setRentTarget] = useState<string>('');
  const [forcedOwn, setForcedOwn] = useState<string>('');
  const [forcedTarget, setForcedTarget] = useState<Target | undefined>();
  const noPlays = game.playsUsed >= 3;
  const commit = (command: GameCommand) => {
    if (onAction(command)) onClose();
  };
  const title = card.kind === 'property' ? 'Build your property portfolio' : card.kind === 'money' ? 'Add this card to your bank' : card.kind === 'rent' ? 'Charge rent' : ACTION_INFO[card.action!].name;

  const playerButtons = (onSelect: (player: Player) => void) => (
    <div className="target-player-grid">{opponents.map((opponent) => <button className="target-player-button" key={opponent.id} onClick={() => onSelect(opponent)}><span>{opponent.name.charAt(0)}</span>{opponent.name}<ChevronRight size={15} /></button>)}</div>
  );

  return (
    <div className="modal-backdrop action-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="action-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <button className="dialog-close" onClick={onClose} aria-label="Close card actions"><X size={20} /></button>
        <div className="action-dialog-card"><CardView card={card} /></div>
        <div className="action-dialog-content">
          <span className="eyebrow">{card.name} · $${card.value}M</span>
          <h2>{title}</h2>
          {noPlays ? <p className="action-help">All three plays are used. End your turn or discard if needed.</p> : (
            <>
              {card.kind === 'money' && <p className="action-help">Money on your table is always banked. It can be used to pay rent later.</p>}
              {card.kind === 'property' && (
                <><p className="action-help">{card.colors.length > 1 ? 'Choose which set this wildcard should join.' : `Place this card in your ${PROPERTIES[card.colors[0]].name} set.`}</p>
                  <div className="choice-button-list">{card.colors.map((color) => {
                    const set = player.properties.find((s) => s.color === color);
                    const full = (set?.cards.length ?? 0) >= PROPERTIES[color].size;
                    return <button className="choice-button" key={color} onClick={() => commit({ type: 'property', cardId: card.id, color })} disabled={noPlays || full}><i style={{ background: PROPERTIES[color].color }} /><span><strong>{PROPERTIES[color].name}</strong><small>{full ? 'Set complete' : `${set?.cards.length ?? 0} of ${PROPERTIES[color].size} collected`}</small></span>{full ? null : <Check size={17} />}</button>;
                  })}</div>
                  {card.value > 0 && <button className="secondary-button full-button" disabled={noPlays} onClick={() => commit({ type: 'bank', cardId: card.id })}><Banknote size={16} /> Bank as ${card.value}M instead</button>}
                </>
              )}
              {card.kind === 'money' && <button className="primary-button full-button" onClick={() => commit({ type: 'bank', cardId: card.id })}><Banknote size={18} /> Bank ${card.value}M</button>}
              {card.kind === 'rent' && (
                <>
                  <p className="action-help">Choose one of your sets, then choose who pays. Partial sets charge partial rent.</p>
                  <label className="field-label">YOUR SET</label>
                  <div className="choice-button-list compact-choices">{player.properties.filter((s) => s.cards.length && card.colors.includes(s.color)).map((set) => <button className={`choice-button ${rentColor === set.color ? 'choice-selected' : ''}`} key={set.color} onClick={() => setRentColor(set.color)}><i style={{ background: PROPERTIES[set.color].color }} /><span><strong>{PROPERTIES[set.color].name}</strong><small>{rentAmount(set)}M base rent{set.house ? ' · House' : ''}{set.hotel ? ' · Hotel' : ''}</small></span>{rentColor === set.color && <Check size={17} />}</button>)}</div>
                  <label className="field-label">{card.colors.length === 10 ? 'CHARGE ONE PLAYER' : 'CHARGES EVERY OPPONENT'}</label>
                  {card.colors.length === 10 ? playerButtons((target) => setRentTarget(target.id)) : <div className="info-callout">Everyone else will pay this rent, one payment at a time. Each player can respond with Just Say No.</div>}
                  <button className="primary-button full-button" disabled={!rentColor || (card.colors.length === 10 && !rentTarget)} onClick={() => rentColor && commit({ type: 'start_rent', cardId: card.id, color: rentColor, targetId: rentTarget })}><HandCoins size={18} /> Preview rent demand</button>
                  <button className="secondary-button" disabled={noPlays} onClick={() => commit({ type: 'bank', cardId: card.id })}><Banknote size={16} /> Bank this rent card as ${card.value}M</button>
                </>
              )}
              {card.action === 'passgo' && <><p className="action-help">Draw two extra cards. This uses one of your three plays.</p><button className="primary-button full-button" onClick={() => commit({ type: 'pass_go', cardId: card.id })}><ChevronRight size={18} /> Play Pass Go</button></>}
              {card.action === 'birthday' && <><p className="action-help">{ACTION_INFO.birthday.description} You’ll resolve one payment at a time.</p><button className="primary-button full-button" onClick={() => commit({ type: 'birthday', cardId: card.id })}>Collect $2M from everyone</button></>}
              {card.action === 'debt' && <><p className="action-help">Choose one player who owes you $5M.</p>{playerButtons((target) => commit({ type: 'debt', cardId: card.id, targetId: target.id }))}</>}
              {(card.action === 'house' || card.action === 'hotel') && (
                <><p className="action-help">{ACTION_INFO[card.action].description}</p><div className="choice-button-list compact-choices">{player.properties.filter((set) => set.cards.length >= PROPERTIES[set.color].size && PROPERTIES[set.color].improvements && (card.action === 'hotel' ? set.house && !set.hotel : !set.house)).map((set) => <button className="choice-button" key={set.color} onClick={() => commit({ type: 'improvement', cardId: card.id, color: set.color })}><i style={{ background: PROPERTIES[set.color].color }} /><span><strong>{PROPERTIES[set.color].name}</strong><small>Add to this complete set</small></span><Check size={17} /></button>)}</div></>
              )}
              {card.action === 'dealbreaker' && (
                <><p className="action-help">Choose any opponent’s complete set. Houses and Hotels travel with it.</p><div className="target-property-list">{opponents.flatMap((target) => target.properties.filter((set) => set.cards.length >= PROPERTIES[set.color].size).map((set) => <button className="choice-button" key={`${target.id}-${set.color}`} onClick={() => commit({ type: 'steal', cardId: card.id, targetId: target.id, color: set.color, cardIds: set.cards.map((c) => c.id) })}><i style={{ background: PROPERTIES[set.color].color }} /><span><strong>{target.name} · {PROPERTIES[set.color].name}</strong><small>Complete set · {set.cards.length} properties</small></span><ChevronRight size={17} /></button>))}</div></>
              )}
              {card.action === 'sly' && (
                <><p className="action-help">Take one card from an opponent’s incomplete set. Improved sets are protected.</p><div className="target-property-list">{opponents.flatMap((target) => target.properties.filter((set) => set.cards.length < PROPERTIES[set.color].size && !set.house && !set.hotel).map((set) => set.cards.map((targetCard) => <button className="choice-button" key={targetCard.id} onClick={() => commit({ type: 'steal', cardId: card.id, targetId: target.id, color: set.color, cardIds: [targetCard.id] })}><i style={{ background: PROPERTIES[set.color].color }} /><span><strong>{target.name} · {targetCard.name}</strong><small>{PROPERTIES[set.color].name} · {set.cards.length}/{PROPERTIES[set.color].size} set</small></span><ChevronRight size={17} /></button>)))}</div></>
              )}
              {card.action === 'forced' && (
                <>
                  <p className="action-help">First choose one of your properties, then choose an opponent’s property to swap.</p>
                  <label className="field-label">1 · YOUR PROPERTY TO GIVE</label>
                  <div className="chip-selection-list">{player.properties.flatMap((set) => set.cards.map((ownCard) => <button className={forcedOwn === ownCard.id ? 'chip-selected' : ''} key={ownCard.id} onClick={() => setForcedOwn(ownCard.id)}><i style={{ background: PROPERTIES[set.color].color }} />{ownCard.name}</button>))}</div>
                  <label className="field-label">2 · OPPONENT’S PROPERTY TO TAKE</label>
                  <div className="chip-selection-list">{opponents.flatMap((target) => target.properties.filter((set) => set.cards.length < PROPERTIES[set.color].size && !set.house && !set.hotel).flatMap((set) => set.cards.map((targetCard) => <button className={forcedTarget?.card.id === targetCard.id ? 'chip-selected' : ''} key={targetCard.id} onClick={() => setForcedTarget({ player: target, color: set.color, card: targetCard })}><i style={{ background: PROPERTIES[set.color].color }} />{target.name} · {targetCard.name}</button>)))}</div>
                  <button className="primary-button full-button" disabled={!forcedOwn || !forcedTarget} onClick={() => forcedTarget && commit({ type: 'steal', cardId: card.id, targetId: forcedTarget.player.id, color: forcedTarget.color, cardIds: [forcedTarget.card.id], exchangeCardId: forcedOwn })}>Propose property swap</button>
                </>
              )}
              {(card.action === 'double' || card.action === 'justsayno') && <div className="info-callout">{ACTION_INFO[card.action!].description}<br />{card.action === 'double' ? 'Select a rent card first, then double it in the demand preview.' : 'This card stays in your hand until someone acts against you.'}</div>}
              {card.kind === 'action' && <button className="secondary-button full-button" disabled={noPlays} onClick={() => commit({ type: 'bank', cardId: card.id })}><Banknote size={16} /> Bank as ${card.value}M</button>}
            </>
          )}
          {!noPlays && card.kind === 'rent' && <button className="text-button" onClick={onClose}>Cancel selection</button>}
        </div>
      </section>
    </div>
  );
}

export function RentDialog({ game, onAction, onClose }: { game: GameState; onAction: ActionRunner; onClose: () => void }) {
  const proposal = game.rentProposal!;
  const player = game.players[game.currentPlayer];
  const set = player.properties.find((s) => s.color === proposal.color)!;
  const targetName = proposal.targetId === 'all' ? 'Everyone else' : game.players.find((p) => p.id === proposal.targetId)?.name ?? 'Opponent';
  const base = rentAmount(set);
  const amount = base * (proposal.doubleCardId ? 2 : 1);
  const doubleCard = player.hand.find((c) => c.action === 'double');
  const canDouble = !!doubleCard && game.playsUsed + 2 <= 3;
  const commit = (command: GameCommand) => { if (onAction(command)) onClose(); };
  return (
    <div className="modal-backdrop">
      <section className="interaction-dialog rent-dialog" role="dialog" aria-modal="true" aria-label="Rent demand preview">
        <button className="dialog-close" onClick={() => { if (onAction({ type: 'cancel_rent' })) onClose(); }} aria-label="Cancel rent"><X size={20} /></button>
        <span className="eyebrow">RENT DEMAND</span><h2>{targetName} owe{targetName === 'Everyone else' ? '' : 's'} <em>${amount}M</em></h2>
        <div className="rent-breakdown"><span>{PROPERTIES[proposal.color].name}</span><strong>{base}M base{proposal.doubleCardId ? ' × 2' : ''}</strong></div>
        {doubleCard && <button className={`secondary-button ${proposal.doubleCardId ? 'button-active' : ''}`} disabled={!proposal.doubleCardId && !canDouble} onClick={() => commit({ type: 'toggle_double' })}>{proposal.doubleCardId ? 'Remove Double the Rent' : canDouble ? 'Use Double the Rent (+1 play)' : 'Need two plays to double'}</button>}
        <p className="action-help">Your opponent can play Just Say No. Otherwise they choose which table cards to pay with.</p>
        <button className="primary-button full-button" onClick={() => { if (onAction({ type: 'send_rent' })) onClose(); }}><HandCoins size={18} /> Send ${amount}M demand</button>
      </section>
    </div>
  );
}

export function WildcardDialog({ game, card, onAction, onClose }: { game: GameState; card: Card; onAction: ActionRunner; onClose: () => void }) {
  const player = game.players[game.currentPlayer];
  const currentSet = player.properties.find((set) => set.cards.some((c) => c.id === card.id));
  // Leaving a set with a House/Hotel makes it incomplete, so the improvement is discarded.
  const breaksImprovement = Boolean(currentSet && (currentSet.house || currentSet.hotel) && currentSet.cards.length - 1 < PROPERTIES[currentSet.color].size);
  const [pending, setPending] = useState<PropertyColor | null>(null);
  const move = (color: PropertyColor) => {
    if (breaksImprovement && pending !== color) { setPending(color); return; }
    if (onAction({ type: 'reassign_wildcard', cardId: card.id, color })) onClose();
  };
  return (
    <div className="modal-backdrop">
      <section className="interaction-dialog rent-dialog" role="dialog" aria-modal="true" aria-label="Move property wildcard">
        <button className="dialog-close" onClick={onClose} aria-label="Close wildcard move"><X size={20} /></button>
        <span className="eyebrow">FREE REARRANGEMENT · YOUR TURN</span><h2>Move this wildcard</h2>
        <p className="action-help">Currently in {currentSet ? PROPERTIES[currentSet.color].name : 'your properties'}. Moving a wildcard does not use a play.</p>
        {breaksImprovement && <p className="info-callout warn-callout">This set holds a {currentSet?.hotel ? 'Hotel' : 'House'}. Moving the wildcard leaves it incomplete, so the {currentSet?.hotel ? 'Hotel' : 'House'} is discarded.</p>}
        <div className="choice-button-list">{card.colors.map((color) => {
          const dest = player.properties.find((s) => s.color === color);
          const full = (dest?.cards.length ?? 0) >= PROPERTIES[color].size;
          return <button className={`choice-button ${pending === color ? 'choice-confirm' : ''}`} key={color} disabled={currentSet?.color === color || full} onClick={() => move(color)}><i style={{ background: PROPERTIES[color].color }} /><span><strong>{PROPERTIES[color].name}</strong><small>{currentSet?.color === color ? 'Current set' : full ? 'Set complete' : pending === color ? 'Click again to discard the improvement' : 'Move to this set'}</small></span><ChevronRight size={17} /></button>;
        })}</div>
        {pending && <button className="text-button" onClick={() => setPending(null)}>Keep the improvement</button>}
      </section>
    </div>
  );
}
