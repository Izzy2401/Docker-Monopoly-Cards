import { AlertTriangle, Check, HandCoins, OctagonX, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PROPERTIES } from '../game/constants';
import { cardValue, completeSets, interactionLabel, interactionRespondent, payableCards, suggestedPayment } from '../game/engine';
import type { GameCommand } from '../game/commands';
import type { Card, GameState, Player, PropertyColor, PropertySet } from '../game/types';
import { CardView } from './CardView';

type ActionRunner = (command: GameCommand) => boolean;

type PaymentGroup =
  | { kind: 'bank'; label: string; total: number; cards: Card[] }
  | { kind: 'set'; set: PropertySet; label: string; total: number; cards: Card[] };

function setOf(player: Player, card: Card): PropertySet | undefined {
  return player.properties.find((set) => set.cards.some((held) => held.id === card.id) || set.house?.id === card.id || set.hotel?.id === card.id);
}

/** Groups payable cards so the debtor can see which cards belong together. */
function paymentGroups(player: Player, payable: Card[]): PaymentGroup[] {
  const bankCards = payable.filter((card) => player.bank.some((held) => held.id === card.id));
  const groups: PaymentGroup[] = [];
  if (bankCards.length) {
    groups.push({ kind: 'bank', label: 'BANK · CASH', total: bankCards.reduce((sum, card) => sum + card.value, 0), cards: bankCards });
  }
  for (const set of player.properties) {
    const held = [...set.cards, ...(set.house ? [set.house] : []), ...(set.hotel ? [set.hotel] : [])];
    const cards = payable.filter((card) => held.some((owned) => owned.id === card.id));
    if (!cards.length) continue;
    groups.push({
      kind: 'set',
      set,
      label: PROPERTIES[set.color].name,
      total: cards.reduce((sum, card) => sum + card.value, 0),
      cards,
    });
  }
  return groups;
}

function setCompleteness(set: PropertySet): { complete: boolean; text: string } {
  const size = PROPERTIES[set.color].size;
  const complete = set.cards.length >= size;
  return {
    complete,
    text: `${set.cards.length}/${size}${complete ? ' · complete' : ''}${set.house ? ' · House' : ''}${set.hotel ? ' · Hotel' : ''}`,
  };
}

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
    <details className="table-snapshot">
      <summary><span className="snapshot-title">TABLE SNAPSHOT</span><span className="snapshot-toggle">Show</span></summary>
      <div className="snapshot-rows">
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
    </details>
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
  const available = debtor ? payableCards(debtor) : [];
  const availableIds = available.map((card) => card.id).join(',');
  useEffect(() => {
    // Re-suggest whenever the demand or the cards on the table change, so the list
    // always reflects what is actually payable right now.
    setSelected(debtor ? suggestedPayment(debtor, amount) : []);
  }, [debtor?.id, amount, interaction.description, availableIds]);
  const excluded = debtor ? [...debtor.bank, ...debtor.properties.flatMap((set) => set.cards)].filter((card) => card.value <= 0) : [];
  const selectedTotal = available.filter((card) => selected.includes(card.id)).reduce((sum, card) => sum + cardValue(card), 0);
  const availableTotal = available.reduce((sum, card) => sum + cardValue(card), 0);
  const enough = selectedTotal >= Math.min(amount, availableTotal);
  const suggestion = debtor ? suggestedPayment(debtor, amount) : [];
  const suggestionTotal = available.filter((card) => suggestion.includes(card.id)).reduce((sum, card) => sum + cardValue(card), 0);
  const exact = suggestionTotal === amount;
  const minimumOverpay = Math.max(0, suggestionTotal - amount);
  const currentOverpay = Math.max(0, selectedTotal - amount);
  // Grouping lets the debtor see which cards sit together before choosing.
  const groups = debtor ? paymentGroups(debtor, available) : [];
  const setForCard = (card: Card): PropertySet | undefined => debtor ? setOf(debtor, card) : undefined;
  const selectedSetIds = new Map<PropertyColor, number>();
  for (const card of available) {
    if (!selected.includes(card.id)) continue;
    const set = setForCard(card);
    if (!set) continue;
    selectedSetIds.set(set.color, (selectedSetIds.get(set.color) ?? 0) + 1);
  }
  // A complete set is broken the moment one of its cards leaves the table.
  const brokenSets = [...selectedSetIds.entries()]
    .map(([color]) => debtor?.properties.find((candidate) => candidate.color === color))
    .filter((set): set is PropertySet => Boolean(set))
    .filter((set) => set.cards.length >= PROPERTIES[set.color].size);
  const setsWithImprovements = brokenSets.filter((set) => Boolean(set.house || set.hotel));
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
      <section className="interaction-dialog payment-dialog" role="dialog" aria-modal="true" aria-label="Table action">
        <header className="dialog-head">
          <span className="eyebrow">{blocked ? 'ACTION BLOCKED' : interaction.type === 'payment' ? 'PAYMENT DEMAND' : 'PROPERTY ACTION'}</span>
          <div className="dialog-head-row">
            {interaction.type === 'payment' ? <div className="payment-icon payment-icon-sm"><HandCoins size={18} /></div> : <div className="payment-icon payment-icon-sm"><ShieldCheck size={18} /></div>}
            <h2>{interaction.description}</h2>
            {interaction.type === 'payment' && <div className="demand-amount">${interaction.amount}<span>M</span></div>}
          </div>
        </header>
        <div className="dialog-body">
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
            {groups.map((group) => {
              const groupSet = group.kind === 'set' ? group.set : undefined;
              const completeness = groupSet ? setCompleteness(groupSet) : undefined;
              const chosen = group.cards.filter((card) => selected.includes(card.id));
              const leavesSet = groupSet && chosen.length > 0;
              return (
                <div className={`payment-group ${leavesSet ? 'payment-group-touched' : ''}`} key={group.kind === 'set' ? group.set.color : 'bank'}>
                  <div className="payment-group-heading">
                    {groupSet && <i className="set-swatch" style={{ background: PROPERTIES[groupSet.color].color }} />}
                    <span>{group.kind === 'set' ? group.label.toUpperCase() : group.label}</span>
                    {completeness && <em className={completeness.complete ? 'set-complete' : ''}>{completeness.text}</em>}
                    <b>${group.total}M</b>
                  </div>
                  {leavesSet && <p className="payment-group-warning"><AlertTriangle size={13} />Paying from this set breaks it into {completeness?.complete ? 'an incomplete set' : 'smaller parts'} — {chosen.map((card) => card.name).join(', ')} leave{chosen.length === 1 ? 's' : ''} the set.</p>}
                  <div className="payment-card-grid">
                    {group.cards.map((card) => {
                      const cardSet = setForCard(card);
                      const inCompleteSet = cardSet ? setCompleteness(cardSet).complete : false;
                      return <button
                        className={[
                          'payment-card',
                          selected.includes(card.id) ? 'payment-card-selected' : '',
                          inCompleteSet ? 'payment-card-from-set' : '',
                        ].filter(Boolean).join(' ')}
                        key={card.id}
                        title={`${card.name} · $${card.value}M${inCompleteSet ? ` · in your ${PROPERTIES[cardSet!.color].name} set` : ''}`}
                        onClick={() => setSelected((current) => current.includes(card.id) ? current.filter((id) => id !== card.id) : [...current, card.id])}
                      >
                        <CardView card={card} small />
                        <span>{selected.includes(card.id) && <Check size={12} />}{card.kind === 'action' ? `${card.name} · ` : ''}${card.value}M</span>
                      </button>;
                    })}
                  </div>
                </div>
              );
            })}
            {brokenSets.length > 0 && <p className="payment-break-callout"><AlertTriangle size={14} />This payment breaks {brokenSets.length === 1 ? `your complete ${PROPERTIES[brokenSets[0].color].name} set` : `${brokenSets.length} complete sets`}. Pay anyway if you need to — the set is not lost for good.{setsWithImprovements.length > 0 ? ` A ${setsWithImprovements[0].hotel ? 'Hotel' : 'House'} on ${PROPERTIES[setsWithImprovements[0].color].name} will be discarded.` : ''}</p>}
          </div>
        )}
        {canPay && available.length === 0 && <>
          <p className="payment-empty-note">{excluded.length > 0
            ? `Nothing on your table can be paid — ${excluded.map((card) => card.name).join(', ')} ${excluded.length === 1 ? 'has' : 'have'} no cash value. You pay nothing.`
            : 'You have no bank cards and no properties to pay with. You pay nothing.'}</p>
        </>}
        {!respondentIsHuman && interaction.type === 'payment' && debtor?.isBot && <div className="bot-thinking"><span className="thinking-dots"><i /><i /><i /></span>{debtor.name} is choosing payment cards…</div>}
        </div>
        {(canPay && available.length > 0) || (canPay && available.length === 0) ? <footer className="dialog-foot">
          {canPay && available.length > 0 && <div className="foot-summary"><span>Selected</span><strong>${selectedTotal}M <em>/ ${interaction.amount}M</em></strong>{currentOverpay > 0 && <b className="foot-overpay">+${currentOverpay}M over</b>}</div>}
          {canPay && available.length > 0
            ? <button className="primary-button full-button" disabled={!enough} onClick={() => onAction({ type: 'pay', cardIds: selected })}><HandCoins size={18} /> Pay ${selectedTotal}M{currentOverpay > 0 ? ` · overpay $${currentOverpay}M` : ''}</button>
            : <button className="primary-button full-button" onClick={() => onAction({ type: 'allow' })}>Pay nothing <HandCoins size={18} /></button>}
        </footer> : null}
      </section>
    </div>
  );
}
