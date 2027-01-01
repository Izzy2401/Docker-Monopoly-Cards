import { ACTION_INFO, PROPERTIES } from './constants';
import {
  allowAction, bankCard, completeSets, current, discardForLimit, drawTurnCards,
  endTurn, interactionRespondent, payInteraction, playDebtOrBirthday, playImprovement,
  playJustSayNo, playPassGo, playProperty, playSteal, rentAmount, sendRent, startRent,
  suggestedPayment, toggleRentDouble,
} from './engine';
import type { Card, GameState, PropertyColor } from './types';
import { SAY_NO_CHANCE, STEAL_SKIP_CHANCE, WEAK_TARGET_CHANCE, type Difficulty } from '../settings';

function bestWildcardColor(card: Card, player: GameState['players'][number]): PropertyColor | undefined {
  // Never place a property on a set that is already complete.
  const open = card.colors.filter((color) => {
    const set = player.properties.find((s) => s.color === color);
    return !set || set.cards.length < PROPERTIES[color].size;
  });
  if (!open.length) return undefined;
  return [...open].sort((a, b) => {
    const setA = player.properties.find((s) => s.color === a);
    const setB = player.properties.find((s) => s.color === b);
    const progressA = setA ? setA.cards.length / PROPERTIES[a].size : 0;
    const progressB = setB ? setB.cards.length / PROPERTIES[b].size : 0;
    return progressB - progressA;
  })[0];
}

function chooseTarget(state: GameState, actorId: string, difficulty: Difficulty = 'normal') {
  const opponents = state.players
    .filter((p) => p.id !== actorId)
    .sort((a, b) => completeSets(b) - completeSets(a));
  if (!opponents.length) return undefined;
  // A casual bot sometimes aims at whoever is furthest behind instead of the leader.
  if (opponents.length > 1 && Math.random() < WEAK_TARGET_CHANCE[difficulty]) return opponents[opponents.length - 1];
  return opponents[0];
}

function tryBotPropertyAction(state: GameState): GameState | null {
  const p = current(state);
  const property = p.hand.filter((c) => {
    if (c.kind !== 'property') return false;
    return c.colors.some((color) => {
      const set = p.properties.find((s) => s.color === color);
      return !set || set.cards.length < PROPERTIES[color].size;
    });
  }).sort((a, b) => {
    const progress = (card: Card) => Math.max(...card.colors.map((color) => {
      const set = p.properties.find((s) => s.color === color);
      return set ? set.cards.length / PROPERTIES[color].size : 0;
    }));
    return progress(b) - progress(a);
  })[0];
  if (property) {
    const color = bestWildcardColor(property, p);
    if (color) return playProperty(state, property.id, property.colors.length > 1 ? color : property.colors[0]);
  }

  const improvement = p.hand.find((c) => c.action === 'hotel') ?? p.hand.find((c) => c.action === 'house');
  if (improvement) {
    const set = p.properties.find((s) => s.cards.length >= PROPERTIES[s.color].size && PROPERTIES[s.color].improvements && (improvement.action === 'hotel' ? s.house && !s.hotel : !s.house));
    if (set) return playImprovement(state, improvement.id, set.color);
  }
  return null;
}

function tryBotSteal(state: GameState, difficulty: Difficulty = 'normal'): GameState | null {
  const p = current(state);
  if (Math.random() < STEAL_SKIP_CHANCE[difficulty]) return null;
  const opponents = state.players.filter((opponent) => opponent.id !== p.id);
  const breaker = p.hand.find((c) => c.action === 'dealbreaker');
  if (breaker) {
    for (const target of opponents.sort((a, b) => completeSets(b) - completeSets(a))) {
      const set = target.properties.find((s) => s.cards.length >= PROPERTIES[s.color].size);
      if (set) return playSteal(state, breaker.id, target.id, set.color, set.cards.map((c) => c.id));
    }
  }
  const sly = p.hand.find((c) => c.action === 'sly');
  if (sly) {
    for (const target of opponents) {
      const set = target.properties.find((s) => s.cards.length < PROPERTIES[s.color].size && !s.house && !s.hotel);
      if (set?.cards.length) return playSteal(state, sly.id, target.id, set.color, [set.cards[0].id]);
    }
  }
  const forced = p.hand.find((c) => c.action === 'forced');
  if (forced) {
    const ownSet = p.properties.find((s) => s.cards.length === 1 && s.cards.length < PROPERTIES[s.color].size && !s.house && !s.hotel);
    if (ownSet) {
      for (const target of opponents) {
        const targetSet = target.properties.find((s) => s.cards.length && s.cards.length < PROPERTIES[s.color].size && !s.house && !s.hotel);
        if (targetSet) return playSteal(state, forced.id, target.id, targetSet.color, [targetSet.cards[0].id], ownSet.cards[0].id);
      }
    }
  }
  return null;
}

function tryBotRent(state: GameState, difficulty: Difficulty = 'normal'): GameState | null {
  const p = current(state);
  const rentCard = p.hand.find((c) => c.kind === 'rent');
  if (!rentCard) return null;
  const set = p.properties.filter((s) => s.cards.length && rentCard.colors.includes(s.color)).sort((a, b) => rentAmount(b) - rentAmount(a))[0];
  if (!set) return null;
  const target = chooseTarget(state, p.id, difficulty);
  if (!target) return null;
  let next = startRent(state, rentCard.id, set.color, target.id);
  const doubleCard = p.hand.find((c) => c.action === 'double');
  if (doubleCard && state.playsUsed + 2 <= 3) next = toggleRentDouble(next);
  return sendRent(next);
}

function tryBotPaymentAction(state: GameState, difficulty: Difficulty = 'normal'): GameState | null {
  const p = current(state);
  const birthday = p.hand.find((c) => c.action === 'birthday');
  if (birthday && state.players.length >= 3) return playDebtOrBirthday(state, birthday.id);
  const debt = p.hand.find((c) => c.action === 'debt');
  if (debt) {
    const target = chooseTarget(state, p.id, difficulty);
    if (target) return playDebtOrBirthday(state, debt.id, target.id);
  }
  return null;
}

export function shouldBotSayNo(state: GameState, playerId: string, difficulty: Difficulty = 'normal'): boolean {
  const interaction = state.interaction;
  if (!interaction || interactionRespondent(state) !== playerId) return false;
  const p = state.players.find((candidate) => candidate.id === playerId)!;
  if (!p.hand.some((card) => card.action === 'justsayno')) return false;
  const chance = SAY_NO_CHANCE[difficulty];
  if (interaction.noCount % 2 === 1) return Math.random() < chance.counter;
  if (interaction.type === 'takeProperty' && interaction.mode === 'full') return Math.random() < chance.full;
  if (interaction.type === 'payment') return Math.random() < (interaction.amount >= 6 ? chance.paymentHigh : interaction.amount >= 4 ? chance.paymentMid : chance.paymentLow);
  return Math.random() < chance.other;
}

export function runBotStep(state: GameState, difficulty: Difficulty = 'normal'): GameState | null {
  if (state.phase === 'gameover') return null;

  if (state.rentProposal) {
    const proposer = current(state);
    if (proposer.isBot) return sendRent(state);
    return null;
  }

  if (state.interaction) {
    const respondentId = interactionRespondent(state);
    const respondent = state.players.find((p) => p.id === respondentId);
    if (!respondent?.isBot) return null;
    if (shouldBotSayNo(state, respondent.id, difficulty)) return playJustSayNo(state, respondent.id);
    if (state.interaction.type === 'takeProperty') return allowAction(state);
    const payment = state.interaction;
    if (payment.type === 'payment') {
      if (payment.noCount % 2 === 1) return allowAction(state);
      const debtor = state.players.find((p) => p.id === payment.debtorId);
      if (debtor?.isBot) {
        const ids = suggestedPayment(debtor, payment.amount);
        return payInteraction(state, ids);
      }
    }
    return allowAction(state);
  }

  const p = current(state);
  if (!p.isBot) return null;
  if (state.phase === 'draw') return drawTurnCards(state);
  if (state.phase === 'discard') {
    const discardable = [...p.hand].sort((a, b) => a.value - b.value)[0];
    return discardForLimit(state, discardable.id);
  }
  if (state.phase !== 'action' || state.playsUsed >= 3) return endTurn(state);

  const actions = [tryBotPropertyAction, (s: GameState) => tryBotSteal(s, difficulty), (s: GameState) => tryBotRent(s, difficulty), (s: GameState) => tryBotPaymentAction(s, difficulty)];
  for (const action of actions) {
    const next = action(state);
    if (next) return next;
  }

  const passGo = p.hand.find((c) => c.action === 'passgo');
  if (passGo && p.hand.length <= 5) return playPassGo(state, passGo.id);
  const money = p.hand.filter((c) => c.kind === 'money').sort((a, b) => a.value - b.value)[0];
  if (money && (p.hand.length > 7 || state.playsUsed > 0)) return bankCard(state, money.id);
  const bankable = p.hand.find((c) => c.kind === 'action' && ['debt', 'birthday', 'house', 'hotel'].includes(c.action ?? ''));
  if (bankable && p.hand.length > 7) return bankCard(state, bankable.id);
  return endTurn(state);
}


export function botActionDescription(card: Card) {
  return card.kind === 'action' && card.action ? ACTION_INFO[card.action].description : card.name;
}
