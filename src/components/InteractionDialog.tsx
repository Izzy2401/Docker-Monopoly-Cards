import { Check, HandCoins, OctagonX, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PROPERTIES } from '../game/constants';
import { cardValue, completeSets, interactionLabel, interactionRespondent, payableCards, suggestedPayment } from '../game/engine';
import type { GameCommand } from '../game/commands';
import type { Card, GameState, Player } from '../game/types';
import { CardView } from './CardView';

type ActionRunner = (command: GameCommand) => boolean;

function tableCard(player: Player, cardId: string): Card | undefined {
  for (const set of player.properties) {
    const found = set.cards.find((card) => card.id === cardId);
    if (found) return found;
    if (set.house?.id === cardId) return set.house;
    if (set.hotel?.id === cardId) return set.hotel;
  }
  return player.bank.find((card) => card.id === cardId);
}

function TableSnapshot({ game, highlightId }: { game: GameState; highlightId: string }) {
  return (
    <div className="table-snapshot">
      <div className="snapshot-title">TABLE SNAPSHOT</div>
      {game.players.map((p) => (
        <div className={`snapshot-row ${p.id === highlightId ? 'snapshot-you' : ''}`} key={p.id}>
          <div className="snapshot-head"><strong>{p.name}</strong><span>{p.hand.length} hand · ${p.bank.reduce((sum, card) => sum + card.value, 0)}M bank · {completeSets(p)}/3 sets</span></div>
          <div className="snapshot-sets">
            {p.properties.length === 0 ? <span className="snapshot-empty">No properties</span> : p.properties.map((set) => (
              <span className="snapshot-set" key={set.color}><i style={{ background: PROPERTIES[set.color].color }} />{PROPERTIES[set.color].name} {set.cards.length}/{PROPERTIES[set.color].size}{set.house ? ' · H' : ''}{set.hotel ? ' · HT' : ''}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function InteractionDialog({ game, onAction, onlineViewerId }: { game: GameState; onAction: ActionRunner; onlineViewerId?: string }) {
  const interaction = game.interaction!;
  const respondentId = interactionRespondent(game)!;
  const respondent = game.players.find((p) => p.id === respondentId)!;
  const respondentIsHuman = !respondent.isBot && (!onlineViewerId || respondent.id === onlineViewerId);
  const hasNo = respondent.hand.some((c) => c.action === 'justsayno');
  const blocked = interaction.noCount % 2 === 1;
  const debtor = interaction.type === 'payment' ? game.players.find((p) => p.id === interaction.debtorId)! : undefined;
  const amount = interaction.type === 'payment' ? interaction.amount : 0;
  const [selected, setSelected] = useState<string[]>(() => debtor ? suggestedPayment(debtor, amount) : []);
  useEffect(() => {
    setSelected(debtor ? suggestedPayment(debtor, amount) : []);
  }, [debtor?.id, amount, interaction.description]);
  const available = debtor ? payableCards(debtor) : [];
  const bankedIds = new Set(debtor?.bank.map((card) => card.id) ?? []);
  const bankCards = available.filter((card) => bankedIds.has(card.id));
  const tableCards = available.filter((card) => !bankedIds.has(card.id));
  const excluded = debtor ? [...debtor.bank, ...debtor.properties.flatMap((set) => set.cards)].filter((card) => card.value <= 0) : [];
  const selectedTotal = available.filter((card) => selected.includes(card.id)).reduce((sum, card) => sum + cardValue(card), 0);
  const availableTotal = available.reduce((sum, card) => sum + cardValue(card), 0);
  const enough = selectedTotal >= Math.min(amount, availableTotal);
  const suggestion = debtor ? suggestedPayment(debtor, amount) : [];
  const suggestionTotal = available.filter((card) => suggestion.includes(card.id)).reduce((sum, card) => sum + cardValue(card), 0);
  const exact = suggestionTotal === amount;
  const minimumOverpay = Math.max(0, suggestionTotal - amount);
  const currentOverpay = Math.max(0, selectedTotal - amount);
  const actor = game.players.find((p) => p.id === (interaction.type === 'payment' ? interaction.creditorId : interaction.actorId))!;
  const target = game.players.find((p) => p.id === (interaction.type === 'payment' ? interaction.debtorId : interaction.targetId))!;
  const canPay = interaction.type === 'payment' && !blocked && !debtor?.isBot && (!onlineViewerId || debtor?.id === onlineViewerId);
  const canAccept = interaction.type === 'takeProperty' && !blocked && !target.isBot && (!onlineViewerId || target.id === onlineViewerId);
  // What is actually at stake, so the target can weigh it before playing Just Say No.
  const targetSet = interaction.type === 'takeProperty' ? target.properties.find((set) => set.color === interaction.color) : undefined;
  const stolen = interaction.type === 'takeProperty'
    ? [
        ...interaction.cardIds.map((cardId) => tableCard(target, cardId)).filter((card): card is Card => Boolean(card)),
        ...(interaction.mode === 'full' && targetSet ? [targetSet.house, targetSet.hotel].filter((card): card is Card => Boolean(card)) : []),
      ]
    : [];
  const offered = interaction.type === 'takeProperty' && interaction.exchangeCardId ? tableCard(actor, interaction.exchangeCardId) : undefined;
  const stolenTotal = stolen.reduce((sum, card) => sum + card.value, 0);

  return (
    <div className="modal-backdrop interaction-backdrop">
      <section className="interaction-dialog" role="dialog" aria-modal="true" aria-label="Table action">
        <span className="eyebrow">{blocked ? 'ACTION BLOCKED' : interaction.type === 'payment' ? 'PAYMENT DEMAND' : 'PROPERTY ACTION'}</span>
        {interaction.type === 'payment' ? <div className="payment-icon"><HandCoins size={28} /></div> : <div className="payment-icon"><ShieldCheck size={28} /></div>}
        <h2>{interaction.description}</h2>
        {interaction.type === 'payment' && <div className="demand-amount">${interaction.amount}<span>M</span></div>}
        {interaction.type === 'takeProperty' && <>
          <p className="action-help">{stolen.length} {PROPERTIES[interaction.color].name} propert{stolen.length === 1 ? 'y' : 'ies'} worth ${stolenTotal}M{offered ? `, exchanged for your ${offered.name}` : ''}.</p>
          <div className="stakes">
            <div className="stakes-group">
              <div className="stakes-heading"><span>TAKING FROM {target.name.toUpperCase()}</span><b>${stolenTotal}M</b></div>
              <div className="stakes-cards">{stolen.map((card) => <CardView card={card} small key={card.id} />)}</div>
            </div>
            {offered && <div className="stakes-group">
              <div className="stakes-heading"><span>GIVING IN EXCHANGE</span><b>${offered.value}M</b></div>
              <div className="stakes-cards"><CardView card={offered} small /></div>
            </div>}
          </div>
        </>}

        {respondentIsHuman ? (
          <div className={`response-panel ${blocked ? 'response-blocked' : ''}`}>
            <span>{blocked ? `${actor.name} blocked this action — it cancels ${interactionLabel(interaction, game)}. ${respondent.name}, do you have another Just Say No?` : `${respondent.name}, do you want to respond?`}</span>
            <div className="response-actions">
              {hasNo && <button className="secondary-button no-button" onClick={() => onAction({ type: 'just_say_no' })}><OctagonX size={17} /> Just Say No</button>}
              {canAccept && <button className="secondary-button" onClick={() => onAction({ type: 'allow' })}>Allow action</button>}
              {blocked && <button className="secondary-button" onClick={() => onAction({ type: 'allow' })}>Let it be cancelled</button>}
              {!hasNo && !canPay && !canAccept && !blocked && <span className="muted-note">No Just Say No in hand.</span>}
            </div>
          </div>
        ) : <div className="bot-thinking"><span className="thinking-dots"><i /><i /><i /></span>{respondent.name} is considering a response…</div>}

        {interaction.type === 'payment' && <TableSnapshot game={game} highlightId={respondentId} />}

        {canPay && available.length > 0 && (
          <div className="payment-selector">
            <div className="payment-selector-heading"><span>Choose cards from {debtor!.name}’s table</span><strong>${selectedTotal}M / ${interaction.amount}M</strong></div>
            <div className="payment-guidance">
              {availableTotal < interaction.amount
                ? <p>You can’t cover the full demand — you’ll pay everything available.</p>
                : exact
                  ? <p>Exact payment available: ${interaction.amount}M.</p>
                  : <p>Minimum possible: ${suggestionTotal}M — overpays by ${minimumOverpay}M because no exact combination exists.</p>}
              {availableTotal >= interaction.amount && <button className="secondary-button" onClick={() => setSelected(suggestion)}>Use minimum</button>}
            </div>
            {bankCards.length > 0 && <>
              <div className="payment-group-heading"><span>BANK · CASH</span><b>${bankCards.reduce((sum, card) => sum + card.value, 0)}M</b></div>
              <div className="payment-card-grid">
                {bankCards.map((card) => <button className={selected.includes(card.id) ? 'payment-card payment-card-selected' : 'payment-card'} key={card.id} title={`${card.name} · $${card.value}M`} onClick={() => setSelected((current) => current.includes(card.id) ? current.filter((id) => id !== card.id) : [...current, card.id])}><CardView card={card} small /><span>{selected.includes(card.id) && <Check size={12} />}{card.kind === 'action' ? `${card.name} · ` : ''}${card.value}M</span></button>)}
              </div>
            </>}
            {tableCards.length > 0 && <>
              <div className="payment-group-heading"><span>PROPERTIES ON THE TABLE</span><b>${tableCards.reduce((sum, card) => sum + card.value, 0)}M</b></div>
              <div className="payment-card-grid">
                {tableCards.map((card) => <button className={selected.includes(card.id) ? 'payment-card payment-card-selected' : 'payment-card'} key={card.id} title={`${card.name} · $${card.value}M`} onClick={() => setSelected((current) => current.includes(card.id) ? current.filter((id) => id !== card.id) : [...current, card.id])}><CardView card={card} small /><span>{selected.includes(card.id) && <Check size={12} />}{card.kind === 'action' ? `${card.name} · ` : ''}${card.value}M</span></button>)}
              </div>
            </>}
            <button className="primary-button full-button" disabled={!enough} onClick={() => onAction({ type: 'pay', cardIds: selected })}><HandCoins size={18} /> Pay ${selectedTotal}M{currentOverpay > 0 ? ` · overpay $${currentOverpay}M` : ''}</button>
          </div>
        )}
        {canPay && available.length === 0 && <>
          <p className="payment-empty-note">{excluded.length > 0
            ? `Nothing on your table can be paid — ${excluded.map((card) => card.name).join(', ')} ${excluded.length === 1 ? 'has' : 'have'} no cash value. You pay nothing.`
            : 'You have no bank cards and no properties to pay with. You pay nothing.'}</p>
          <button className="primary-button full-button" onClick={() => onAction({ type: 'allow' })}>Pay nothing <HandCoins size={18} /></button>
        </>}
        {!respondentIsHuman && interaction.type === 'payment' && debtor?.isBot && <div className="bot-thinking"><span className="thinking-dots"><i /><i /><i /></span>{debtor.name} is choosing payment cards…</div>}
      </section>
    </div>
  );
}
