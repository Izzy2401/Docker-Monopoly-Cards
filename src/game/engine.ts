import { ACTION_INFO, COLOR_ORDER, PROPERTIES, createDeck } from './constants';
import type { Card, GameState, Interaction, PlayerSetup, PropertyColor } from './types';

export class GameError extends Error {}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// The whole game is kept so the history panel can show every event from the deal onward.
const LOG_LIMIT = 1000;

function log(state: GameState, text: string, tone: 'good' | 'bad' | 'neutral' | 'action' = 'neutral') {
  state.log.push({ id: `event-${state.turn}-${state.log.length}-${state.deck.length}`, text, tone });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
  state.lastEvent = text;
}

export function current(state: GameState) {
  return state.players[state.currentPlayer];
}

function player(state: GameState, id: string) {
  const found = state.players.find((p) => p.id === id);
  if (!found) throw new GameError('Player not found.');
  return found;
}

function removeFromHand(p: GameState['players'][number], cardId: string): Card {
  const index = p.hand.findIndex((card) => card.id === cardId);
  if (index < 0) throw new GameError('Card is not in hand.');
  return p.hand.splice(index, 1)[0];
}

export function possessive(name: string): string {
  return name.trim().toLowerCase() === 'you' ? 'Your' : `${name}’s`;
}

// Keeps the log readable when the local player is named "You".
function verbFor(name: string, third: string, second: string): string {
  return name.trim().toLowerCase() === 'you' ? second : third;
}

export function interactionLabel(interaction: Interaction, state: GameState): string {
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? 'Someone';
  if (interaction.type === 'payment') {
    const source = interaction.source === 'debt'
      ? 'Debt Collector demand'
      : interaction.source === 'birthday'
        ? 'It’s My Birthday demand'
        : `${interaction.color ? PROPERTIES[interaction.color].name : 'property'} rent demand`;
    return `${possessive(name(interaction.creditorId))} ${source} of $${interaction.amount}M`;
  }
  const action = interaction.mode === 'full' ? 'dealbreaker' : interaction.mode === 'sly' ? 'sly' : 'forced';
  return `${possessive(name(interaction.actorId))} ${ACTION_INFO[action].name} on ${PROPERTIES[interaction.color].name}`;
}

function ensurePlay(state: GameState, _card: Card) {
  if (state.phase !== 'action') throw new GameError('Wait for the play phase.');
  if (state.interaction || state.rentProposal) throw new GameError('Resolve the current action first.');
  if (state.playsUsed >= 3) throw new GameError('You have already used three plays this turn.');
}

export function createGame(setups: PlayerSetup[], rng: () => number = Math.random): GameState {
  if (setups.length < 2 || setups.length > 8) throw new GameError('Choose between two and eight players.');
  // Six or more players use two shuffled decks, as Hasbro specifies.
  const deck = shuffle(createDeck(setups.length > 5 ? 2 : 1), rng);
  const players = setups.map((setup, index) => ({
    id: setup.id ?? `player-${index}`,
    name: setup.name.trim() || `Player ${index + 1}`,
    isBot: setup.isBot,
    hand: deck.splice(0, 5),
    bank: [],
    properties: [],
  }));
  // Who opens is drawn at random, so the human is not always first.
  const firstPlayer = Math.floor(rng() * players.length);
  const state: GameState = {
    players, deck, discard: [], currentPlayer: firstPlayer, firstPlayer, phase: 'draw', playsUsed: 0,
    turn: 1, log: [], lastEvent: '',
  };
  log(state, `The cards are dealt. ${players[firstPlayer].name} opens the game. Three complete sets win.`, 'good');
  return state;
}

export function drawCards(state: GameState, playerId: string, count: number): GameState {
  const next = clone(state);
  const p = player(next, playerId);
  if (next.deck.length < count) {
    next.deck = shuffle([...next.deck, ...next.discard], rngOrDefault);
    next.discard = [];
    if (next.deck.length) log(next, 'The discard pile was shuffled to make a new draw pile.');
  }
  const drawn = next.deck.splice(0, Math.min(count, next.deck.length));
  p.hand.push(...drawn);
  return next;
}

// Kept separate so tests can provide deterministic shuffling where needed.
const rngOrDefault = Math.random;

export function drawTurnCards(state: GameState): GameState {
  if (state.phase !== 'draw') throw new GameError('You have already drawn this turn.');
  const p = current(state);
  const drawCount = p.hand.length === 0 ? 5 : 2;
  const next = drawCards(state, p.id, drawCount);
  next.phase = 'action';
  log(next, `${p.name} drew ${drawCount === 5 ? 'five' : 'two'} cards${drawCount === 5 ? ' from an empty hand' : ''}.`, 'action');
  next.lastEvent = `${p.name}, play up to three cards or end your turn. Draw five next time only if you start empty.`;
  return next;
}

export function bankTotal(playerState: GameState['players'][number]): number {
  return playerState.bank.reduce((sum, card) => sum + card.value, 0);
}

export function completeSets(playerState: GameState['players'][number]): number {
  return playerState.properties.filter((set) => set.cards.length >= PROPERTIES[set.color].size).length;
}

function checkWinner(state: GameState) {
  const winner = state.players.find((p) => completeSets(p) >= 3);
  if (winner) {
    state.winnerId = winner.id;
    state.phase = 'gameover';
    state.interaction = undefined;
    state.rentProposal = undefined;
    state.queuedInteractions = [];
    log(state, `${winner.name} completed three sets and wins the deal!`, 'good');
  }
}

function addPropertyToPlayer(p: GameState['players'][number], original: Card, preferredColor?: PropertyColor) {
  const card = { ...original };
  let color = preferredColor && card.colors.includes(preferredColor) ? preferredColor : card.assignedColor && card.colors.includes(card.assignedColor) ? card.assignedColor : undefined;
  if (!color) {
    color = card.colors.find((c) => p.properties.some((set) => set.color === c && set.cards.length < PROPERTIES[c].size))
      ?? card.colors.find((c) => p.properties.some((set) => set.color === c))
      ?? card.colors[0];
  }
  card.assignedColor = color;
  let set = p.properties.find((s) => s.color === color);
  if (!set) {
    set = { color, cards: [] };
    p.properties.push(set);
  }
  set.cards.push(card);
  p.properties.sort((a, b) => COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color));
}

function consumePlay(state: GameState) {
  if (state.playsUsed >= 3) throw new GameError('You cannot use more than three plays in one turn.');
  state.playsUsed++;
}

export function bankCard(state: GameState, cardId: string): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card) throw new GameError('Card is not in hand.');
  ensurePlay(next, card);
  // Every card with a printed cash value can be banked — money, action, rent,
  // House/Hotel and property cards alike. The only cards barred are the valueless
  // multicolor wildcards.
  if (card.value <= 0) throw new GameError('This card has no cash value and cannot be banked.');
  p.hand = p.hand.filter((c) => c.id !== cardId);
  p.bank.push(card);
  consumePlay(next);
  log(next, `${p.name} banked ${card.name} worth $${card.value}M.`);
  return next;
}

export function playProperty(state: GameState, cardId: string, color?: PropertyColor): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card || card.kind !== 'property') throw new GameError('Choose a property card.');
  ensurePlay(next, card);
  if (card.colors.length > 1 && !color) throw new GameError('Choose a color for this wildcard.');
  if (color && !card.colors.includes(color)) throw new GameError('This wildcard cannot join that set.');
  // A set never holds more cards than its color needs.
  const targetColor = color ?? card.colors[0];
  const existing = p.properties.find((s) => s.color === targetColor);
  if (existing && existing.cards.length >= PROPERTIES[targetColor].size) {
    throw new GameError(`That ${PROPERTIES[targetColor].name} set is already complete.`);
  }
  p.hand = p.hand.filter((c) => c.id !== cardId);
  addPropertyToPlayer(p, card, color);
  consumePlay(next);
  log(next, `${p.name} added ${card.name} to ${PROPERTIES[color ?? card.colors[0]].name}.`, 'action');
  checkWinner(next);
  return next;
}

export function playPassGo(state: GameState, cardId: string): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card || card.action !== 'passgo') throw new GameError('Choose a Pass Go card.');
  ensurePlay(next, card);
  removeFromHand(p, cardId);
  next.discard.push(card);
  consumePlay(next);
  const drawn = drawCards(next, p.id, 2);
  next.players = drawn.players;
  next.deck = drawn.deck;
  next.discard = drawn.discard;
  log(next, `${p.name} played Pass Go and drew two cards.`, 'good');
  return next;
}

export function playImprovement(state: GameState, cardId: string, color: PropertyColor): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card || (card.action !== 'house' && card.action !== 'hotel')) throw new GameError('Choose a House or Hotel card.');
  ensurePlay(next, card);
  const set = p.properties.find((s) => s.color === color);
  if (!set || set.cards.length < PROPERTIES[color].size) throw new GameError('Improvements require a complete set.');
  if (!PROPERTIES[color].improvements) throw new GameError('Houses and Hotels cannot be built on Railroads or Utilities.');
  if (card.action === 'house' && set.house) throw new GameError('This set already has a House.');
  if (card.action === 'hotel' && (!set.house || set.hotel)) throw new GameError('Build a House first, and only one Hotel per set.');
  removeFromHand(p, cardId);
  set[card.action] = card;
  consumePlay(next);
  log(next, `${p.name} added a ${card.name} to ${PROPERTIES[color].name}.`, 'good');
  return next;
}

export function rentAmount(set: GameState['players'][number]['properties'][number]): number {
  const table = PROPERTIES[set.color]?.rent ?? [];
  // A wildcard can be placed on an already-complete set, so a set may hold more
  // cards than the color has properties. The printed rent chart tops out at its
  // final tier; clamp the lookup instead of reading past the end (which produced
  // `$NaNM` demands that nobody could pay).
  const tier = Math.min(table.length - 1, Math.max(0, set.cards.length - 1));
  return (table[tier] ?? 0) + (set.house ? 3 : 0) + (set.hotel ? 4 : 0);
}

export function startRent(state: GameState, cardId: string, color: PropertyColor, targetId?: string): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card || card.kind !== 'rent') throw new GameError('Choose a rent card.');
  ensurePlay(next, card);
  if (!card.colors.includes(color)) throw new GameError('This rent card does not match that set.');
  const set = p.properties.find((s) => s.color === color);
  if (!set?.cards.length) throw new GameError('Choose one of your property sets to charge rent on.');
  const wildRent = card.colors.length === COLOR_ORDER.length;
  if (wildRent && (!targetId || targetId === p.id || !next.players.some((opponent) => opponent.id === targetId))) throw new GameError('Choose one opponent to pay wild rent.');
  next.rentProposal = { rentCardId: cardId, color, targetId: wildRent ? targetId! : 'all' };
  next.lastEvent = `Choose whether to double the ${PROPERTIES[color].name} rent, then send the demand.`;
  return next;
}

export function toggleRentDouble(state: GameState): GameState {
  const next = clone(state);
  if (!next.rentProposal) throw new GameError('Start a rent charge first.');
  const p = current(next);
  const doubleCard = p.hand.find((c) => c.action === 'double');
  if (next.rentProposal.doubleCardId) {
    next.rentProposal.doubleCardId = undefined;
    return next;
  }
  if (!doubleCard) throw new GameError('You do not have Double the Rent in hand.');
  if (next.playsUsed + 2 > 3) throw new GameError('Rent and Double the Rent need two plays.');
  next.rentProposal.doubleCardId = doubleCard.id;
  return next;
}

export function cancelRent(state: GameState): GameState {
  const next = clone(state);
  next.rentProposal = undefined;
  next.lastEvent = 'Rent charge cancelled. Choose another card.';
  return next;
}

export function sendRent(state: GameState): GameState {
  const next = clone(state);
  const proposal = next.rentProposal;
  if (!proposal) throw new GameError('There is no rent charge to send.');
  const p = current(next);
  const set = p.properties.find((s) => s.color === proposal.color);
  if (!set) throw new GameError('The property set is no longer available.');
  const extra = proposal.doubleCardId ? 1 : 0;
  if (next.playsUsed + 1 + extra > 3) throw new GameError('Not enough plays left for this rent charge.');
  const rentCard = removeFromHand(p, proposal.rentCardId);
  next.discard.push(rentCard);
  let amount = rentAmount(set);
  if (proposal.doubleCardId) {
    const doubleCard = removeFromHand(p, proposal.doubleCardId);
    next.discard.push(doubleCard);
    amount *= 2;
  }
  next.playsUsed += 1 + extra;
  const targets = proposal.targetId === 'all'
    ? next.players.filter((opponent) => opponent.id !== p.id)
    : [player(next, proposal.targetId)];
  const interactions: Interaction[] = targets.map((target) => ({
    type: 'payment', creditorId: p.id, debtorId: target.id, amount,
    source: 'rent', color: proposal.color, noCount: 0,
    description: `${p.name} ${verbFor(p.name, 'charges', 'charge')} $${amount}M ${PROPERTIES[proposal.color].name} rent${extra ? ' (doubled)' : ''}${proposal.targetId === 'all' ? ' to everyone' : ` to ${target.name}`}.`,
  }));
  next.interaction = interactions.shift();
  next.queuedInteractions = interactions;
  next.rentProposal = undefined;
  log(next, next.interaction!.description, 'action');
  return next;
}

export function playDebtOrBirthday(state: GameState, cardId: string, targetId?: string): GameState {
  const next = clone(state);
  const p = current(next);
  const card = p.hand.find((c) => c.id === cardId);
  if (!card || (card.action !== 'debt' && card.action !== 'birthday')) throw new GameError('Choose Debt Collector or It’s My Birthday.');
  ensurePlay(next, card);
  removeFromHand(p, cardId);
  next.discard.push(card);
  consumePlay(next);
  const opponents = next.players.filter((opponent) => opponent.id !== p.id);
  const targets = card.action === 'debt' ? opponents.filter((opponent) => opponent.id === targetId) : opponents;
  if (!targets.length) throw new GameError('Choose an opponent.');
  const amount = card.action === 'debt' ? 5 : 2;
  const interactions: Interaction[] = targets.map((target) => ({
    type: 'payment', creditorId: p.id, debtorId: target.id,
    amount, source: card.action === 'debt' ? 'debt' : 'birthday', noCount: 0,
    description: `${p.name} ${verbFor(p.name, 'collects', 'collect')} $${amount}M from ${target.name} with ${card.name}.`,
  }));
  next.interaction = interactions.shift();
  next.queuedInteractions = interactions;
  log(next, next.interaction!.description, 'action');
  return next;
}

export function playSteal(state: GameState, cardId: string, targetId: string, color: PropertyColor, cardIds: string[], exchangeCardId?: string): GameState {
  const next = clone(state);
  const actor = current(next);
  const card = actor.hand.find((c) => c.id === cardId);
  if (!card || !['dealbreaker', 'sly', 'forced'].includes(card.action ?? '')) throw new GameError('Choose a property action card.');
  ensurePlay(next, card);
  const target = player(next, targetId);
  if (target.id === actor.id) throw new GameError('Choose an opponent’s property.');
  const set = target.properties.find((s) => s.color === color);
  if (!set) throw new GameError('Choose a property set to take from.');
  if (card.action === 'dealbreaker' && set.cards.length < PROPERTIES[color].size) throw new GameError('Deal Breaker only takes a complete set.');
  if (card.action === 'sly' && (set.cards.length >= PROPERTIES[color].size || set.house || set.hotel)) throw new GameError('Sly Deal cannot take from a complete or improved set.');
  if (card.action === 'forced' && (set.cards.length >= PROPERTIES[color].size || set.house || set.hotel)) throw new GameError('Forced Deal cannot take a property from a complete or improved set.');
  if (!cardIds.length || cardIds.some((id) => !set.cards.some((c) => c.id === id))) throw new GameError('Select a property card to take.');
  const maxCards = card.action === 'dealbreaker' ? set.cards.length : 1;
  if (cardIds.length > maxCards) throw new GameError('This card takes only one property.');
  if (card.action === 'forced') {
    const ownSet = actor.properties.find((s) => s.cards.some((c) => c.id === exchangeCardId));
    if (!ownSet) throw new GameError('Choose one of your own properties to swap.');
  }
  removeFromHand(actor, cardId);
  next.discard.push(card);
  consumePlay(next);
  const description = card.action === 'forced'
    ? `${actor.name} ${verbFor(actor.name, 'forces', 'force')} a property swap with ${target.name}.`
    : `${actor.name} ${verbFor(actor.name, 'plays', 'play')} ${card.name} against ${target.name}’s ${PROPERTIES[color].name} set.`;
  next.interaction = {
    type: 'takeProperty', actorId: actor.id, targetId: target.id, color, cardIds,
    mode: card.action === 'dealbreaker' ? 'full' : card.action === 'sly' ? 'sly' : 'forced', exchangeCardId, noCount: 0, description,
  };
  log(next, description, 'action');
  return next;
}

export function interactionRespondent(state: GameState): string | undefined {
  if (!state.interaction) return undefined;
  return state.interaction.noCount % 2 === 0
    ? (state.interaction.type === 'payment' ? state.interaction.debtorId : state.interaction.targetId)
    : (state.interaction.type === 'payment' ? state.interaction.creditorId : state.interaction.actorId);
}

export function playJustSayNo(state: GameState, playerId: string): GameState {
  const next = clone(state);
  const respondent = interactionRespondent(next);
  if (!next.interaction || respondent !== playerId) throw new GameError('This is not your Just Say No opportunity.');
  const p = player(next, playerId);
  const card = p.hand.find((c) => c.action === 'justsayno');
  if (!card) throw new GameError('You do not have Just Say No in hand.');
  const before = next.interaction.noCount;
  const previousNoPlayer = before % 2 === 1
    ? interactionRespondent({ ...next, interaction: { ...next.interaction, noCount: Math.max(0, before - 1) } })
    : undefined;
  removeFromHand(p, card.id);
  next.discard.push(card);
  next.interaction.noCount++;
  const cancelling = previousNoPlayer
    ? `${possessive(player(next, previousNoPlayer).name)} Just Say No`
    : interactionLabel(next.interaction, next);
  const other = interactionRespondent(next);
  log(next, `${p.name} played Just Say No, cancelling ${cancelling}. ${other ? player(next, other).name : 'The other player'} may counter.`, 'bad');
  return next;
}

function discardIncompleteImprovements(p: GameState['players'][number], discard: Card[]) {
  for (const set of p.properties) {
    if (set.cards.length < PROPERTIES[set.color].size) {
      if (set.house) discard.push(set.house);
      if (set.hotel) discard.push(set.hotel);
      set.house = undefined;
      set.hotel = undefined;
    }
  }
}

function resolveSteal(next: GameState) {
  const interaction = next.interaction;
  if (!interaction || interaction.type !== 'takeProperty') return;
  const actor = player(next, interaction.actorId);
  const target = player(next, interaction.targetId);
  const targetSet = target.properties.find((s) => s.color === colorSafe(interaction.color));
  if (!targetSet) return;
  const taken: Card[] = [];
  for (const id of interaction.cardIds) {
    const index = targetSet.cards.findIndex((c) => c.id === id);
    if (index >= 0) taken.push(targetSet.cards.splice(index, 1)[0]);
  }
  if (interaction.mode === 'full') {
    if (targetSet.house) taken.push(targetSet.house);
    if (targetSet.hotel) taken.push(targetSet.hotel);
  }
  for (const card of taken) {
    if (card.action === 'house' || card.action === 'hotel') {
      const destination = actor.properties.find((s) => s.color === interaction.color) ?? { color: interaction.color, cards: [] };
      if (!actor.properties.includes(destination)) actor.properties.push(destination);
      // Only one House and one Hotel may sit on a set; retire any card already there.
      if (destination[card.action!]) next.discard.push(destination[card.action!]!);
      destination[card.action!] = card;
    } else {
      addPropertyToPlayer(actor, card, interaction.color);
    }
  }
  const transfers: NonNullable<GameState['lastTransfers']> = [];
  if (taken.length) transfers.push({ cardIds: taken.map((c) => c.id), fromId: target.id, toId: actor.id, kind: 'steal' });
  if (interaction.exchangeCardId) {
    const ownSet = actor.properties.find((s) => s.cards.some((c) => c.id === interaction.exchangeCardId));
    const index = ownSet?.cards.findIndex((c) => c.id === interaction.exchangeCardId) ?? -1;
    if (ownSet && index >= 0) {
      const [exchanged] = ownSet.cards.splice(index, 1);
      addPropertyToPlayer(target, exchanged, interaction.color);
      transfers.push({ cardIds: [exchanged.id], fromId: actor.id, toId: target.id, kind: 'swap' });
    }
  }
  if (transfers.length) {
    next.lastTransfers = transfers;
    next.transferSeq = (next.transferSeq ?? 0) + 1;
  }
  actor.properties = actor.properties.filter((s) => s.cards.length || s.house || s.hotel);
  target.properties = target.properties.filter((s) => s.cards.length || s.house || s.hotel);
  discardIncompleteImprovements(actor, next.discard);
  discardIncompleteImprovements(target, next.discard);
  log(next, `${actor.name} took ${taken.filter((c) => c.kind === 'property').length} ${PROPERTIES[interaction.color].name} propert${taken.length === 1 ? 'y' : 'ies'} from ${target.name}.`, 'good');
  next.interaction = undefined;
  checkWinner(next);
  if (!next.winnerId && next.queuedInteractions?.length) next.interaction = next.queuedInteractions.shift();
}

function colorSafe(color: PropertyColor) {
  return color;
}

export function allowAction(state: GameState): GameState {
  const next = clone(state);
  const interaction = next.interaction;
  if (!interaction) throw new GameError('There is no action to allow.');
  if (interaction.noCount % 2 === 1) {
    const actorName = player(next, interaction.type === 'payment' ? interaction.creditorId : interaction.actorId).name;
    log(next, `${actorName} accepted the cancellation — ${interactionLabel(interaction, next)} is void.`, 'bad');
    next.interaction = undefined;
    if (next.queuedInteractions?.length) next.interaction = next.queuedInteractions.shift();
    return next;
  }
  if (interaction.type === 'takeProperty') resolveSteal(next);
  else if (payableCards(player(next, interaction.debtorId)).length === 0) {
    log(next, `${player(next, interaction.debtorId).name} has nothing to pay.`);
    next.interaction = undefined;
    if (next.queuedInteractions?.length) next.interaction = next.queuedInteractions.shift();
  }
  return next;
}

export function payableCards(p: GameState['players'][number]): Card[] {
  return [...p.bank, ...p.properties.flatMap((set) => [...set.cards, ...(set.house ? [set.house] : []), ...(set.hotel ? [set.hotel] : [])])].filter((card) => card.value > 0);
}

export function cardValue(card: Card) {
  return card.value;
}

type PaymentSelection = { ids: string[]; propertyCount: number; brokenSets: number; sets: Set<string> };

function betterPaymentSelection(candidate: PaymentSelection, incumbent: PaymentSelection) {
  // Breaking a complete set costs far more than the card's face value, so avoid it first.
  if (candidate.brokenSets !== incumbent.brokenSets) return candidate.brokenSets < incumbent.brokenSets;
  // Keep property cards on the table when two selections have the same value.
  if (candidate.propertyCount !== incumbent.propertyCount) return candidate.propertyCount < incumbent.propertyCount;
  return candidate.ids.length < incumbent.ids.length;
}

function paymentSelection(cards: Card[], target: number, bankIds: Set<string>, setOfCard: (card: Card) => string | undefined): string[] {
  const total = cards.reduce((sum, card) => sum + cardValue(card), 0);
  const states: Array<PaymentSelection | undefined> = Array.from({ length: total + 1 }, () => undefined);
  states[0] = { ids: [], propertyCount: 0, brokenSets: 0, sets: new Set<string>() };

  // Table values are small integers, so a bounded subset-sum search is exact and cheap.
  // Unlike a greedy ascending sort, this can discover a single exact $2M card.
  for (const card of cards) {
    for (let sum = total - cardValue(card); sum >= 0; sum--) {
      const previous = states[sum];
      if (!previous) continue;
      const nextSum = sum + cardValue(card);
      const setKey = setOfCard(card);
      const candidate: PaymentSelection = {
        ids: [...previous.ids, card.id],
        propertyCount: previous.propertyCount + (bankIds.has(card.id) ? 0 : 1),
        // Count how many complete sets this selection would dismantle.
        brokenSets: previous.brokenSets + (setKey && !previous.sets.has(setKey) ? 1 : 0),
        sets: new Set([...previous.sets, ...(setKey ? [setKey] : [])]),
      };
      const incumbent = states[nextSum];
      if (!incumbent || betterPaymentSelection(candidate, incumbent)) states[nextSum] = candidate;
    }
  }

  // The first sufficient sum is the least overpayment; exact payment wins immediately.
  for (let sum = target; sum <= total; sum++) {
    const selected = states[sum];
    if (selected) return selected.ids;
  }
  return cards.map((card) => card.id);
}

export function suggestedPayment(p: GameState['players'][number], amount: number): string[] {
  const available = payableCards(p);
  const total = available.reduce((sum, card) => sum + cardValue(card), 0);
  if (total <= amount) return available.map((card) => card.id);
  const bankIds = new Set(p.bank.map((card) => card.id));
  // A set that is already complete is only "broken" once a card leaves it, so every
  // card in a complete set is a candidate for the penalty. Incomplete sets cost nothing.
  const completeSetsOf = new Map<string, number>();
  for (const set of p.properties) {
    if (set.cards.length >= PROPERTIES[set.color].size) completeSetsOf.set(set.color, set.cards.length);
  }
  return paymentSelection(available, Math.min(amount, total), bankIds, (card) => {
    for (const [color, size] of completeSetsOf) {
      if (card.colors.length === 1 && card.colors[0] === color && size > 0) return color;
      // Wildcards count toward whichever set they are sitting in.
      if (card.colors.length > 1) {
        const owner = p.properties.find((set) => set.color === color && set.cards.some((held) => held.id === card.id));
        if (owner) return color;
      }
    }
    return undefined;
  });
}

export function payInteraction(state: GameState, selectedIds: string[]): GameState {
  const next = clone(state);
  const interaction = next.interaction;
  if (!interaction || interaction.type !== 'payment') throw new GameError('There is no payment to make.');
  if (interaction.noCount % 2 === 1) throw new GameError('The payment is currently blocked.');
  const debtor = player(next, interaction.debtorId);
  const creditor = player(next, interaction.creditorId);
  const available = payableCards(debtor);
  const selected = new Set(selectedIds);
  const cards = available.filter((card) => selected.has(card.id));
  const availableTotal = available.reduce((sum, card) => sum + cardValue(card), 0);
  const paid = cards.reduce((sum, card) => sum + cardValue(card), 0);
  if (paid < Math.min(interaction.amount, availableTotal)) throw new GameError('Select enough table cards to cover the payment.');
  for (const card of cards) {
    debtor.bank = debtor.bank.filter((c) => c.id !== card.id);
    for (const set of debtor.properties) {
      set.cards = set.cards.filter((c) => c.id !== card.id);
      if (set.house?.id === card.id) set.house = undefined;
      if (set.hotel?.id === card.id) set.hotel = undefined;
    }
    if (card.kind === 'property') addPropertyToPlayer(creditor, card);
    else creditor.bank.push(card);
  }
  debtor.properties = debtor.properties.filter((set) => set.cards.length || set.house || set.hotel);
  discardIncompleteImprovements(debtor, next.discard);
  if (cards.length) {
    next.lastTransfers = [{ cardIds: cards.map((card) => card.id), fromId: debtor.id, toId: creditor.id, kind: 'pay' }];
    next.transferSeq = (next.transferSeq ?? 0) + 1;
  }
  log(next, `${debtor.name} paid $${paid}M to ${creditor.name}.`, 'bad');
  next.interaction = undefined;
  checkWinner(next);
  if (!next.winnerId && next.queuedInteractions?.length) next.interaction = next.queuedInteractions.shift();
  return next;
}

export function endTurn(state: GameState): GameState {
  const next = clone(state);
  const p = current(next);
  if (next.interaction || next.rentProposal) throw new GameError('Resolve the current action first.');
  if (p.hand.length > 7) {
    next.phase = 'discard';
    next.lastEvent = `Discard ${p.hand.length - 7} card${p.hand.length - 7 === 1 ? '' : 's'} to reach the seven-card limit.`;
    return next;
  }
  return advanceTurn(next);
}

export function advanceTurn(state: GameState): GameState {
  const next = clone(state);
  next.currentPlayer = (next.currentPlayer + 1) % next.players.length;
  // A round closes when play returns to whoever opened the game.
  if (next.currentPlayer === next.firstPlayer) next.turn++;
  next.phase = 'draw';
  next.playsUsed = 0;
  next.rentProposal = undefined;
  next.interaction = undefined;
  next.queuedInteractions = [];
  next.lastEvent = `${current(next).name}, draw two cards.`;
  log(next, `${current(next).name}’s turn begins.`, 'neutral');
  return next;
}

export function discardForLimit(state: GameState, cardId: string): GameState {
  if (state.phase !== 'discard') throw new GameError('You do not need to discard.');
  const next = clone(state);
  const p = current(next);
  const card = removeFromHand(p, cardId);
  next.discard.push(card);
  log(next, `${p.name} discarded ${card.name} to reach the hand limit.`);
  if (p.hand.length <= 7) {
    next.phase = 'action';
    next.lastEvent = 'Hand limit reached. End your turn when ready.';
  }
  return next;
}

export function reassignWildcard(state: GameState, cardId: string, newColor: PropertyColor): GameState {
  const next = clone(state);
  const p = current(next);
  if (next.phase !== 'action' || next.interaction || next.rentProposal) throw new GameError('Rearrange wildcards during your own play phase.');
  const source = p.properties.find((set) => set.cards.some((card) => card.id === cardId));
  const card = source?.cards.find((c) => c.id === cardId);
  if (!source || !card || card.colors.length < 2) throw new GameError('Choose a wildcard already on your table.');
  if (!card.colors.includes(newColor)) throw new GameError('This wildcard cannot join that color.');
  if (source.color === newColor) return next;
  const destination = p.properties.find((s) => s.color === newColor);
  if (destination && destination.cards.length >= PROPERTIES[newColor].size) {
    throw new GameError(`That ${PROPERTIES[newColor].name} set is already complete.`);
  }
  source.cards = source.cards.filter((c) => c.id !== cardId);
  addPropertyToPlayer(p, card, newColor);
  p.properties = p.properties.filter((set) => set.cards.length || set.house || set.hotel);
  discardIncompleteImprovements(p, next.discard);
  log(next, `${p.name} moved ${card.name} to ${PROPERTIES[newColor].name}.`, 'action');
  checkWinner(next);
  return next;
}

export function findCard(state: GameState, cardId: string): Card | undefined {
  return state.players.flatMap((p) => [...p.hand, ...p.bank, ...p.properties.flatMap((s) => [...s.cards, ...(s.house ? [s.house] : []), ...(s.hotel ? [s.hotel] : [])])]).find((c) => c.id === cardId);
}
