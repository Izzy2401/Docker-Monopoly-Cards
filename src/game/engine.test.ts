import { describe, expect, it } from 'vitest';
import { loadLeaderboard, recordWin, summarizeHoldings, winValue } from '../leaderboard';
import { ACTION_INFO, COLOR_ORDER, createDeck } from './constants';
import {
  advanceTurn, allowAction, bankCard, completeSets, createGame, discardForLimit, drawTurnCards, endTurn,
  payInteraction, playDebtOrBirthday, playImprovement, playJustSayNo, playPassGo, playProperty,
  playSteal, payableCards, reassignWildcard, rentAmount, sendRent, startRent, suggestedPayment, toggleRentDouble,
} from './engine';
import { runBotStep } from './ai';
import { DEFAULT_SETTINGS, SAY_NO_CHANCE, STEAL_SKIP_CHANCE, loadSettings } from '../settings';
import { executeCommand } from './commands';
import type { Card, GameState, Player, PropertyColor } from './types';

function card(kind: Card['kind'], name: string, value: number, colors: PropertyColor[] = [], action?: Card['action']): Card {
  return { id: `${kind}-${name}-${Math.random()}`, kind, name, value, colors, action };
}
function money(value: number) { return card('money', `$${value}M`, value); }
function property(color: PropertyColor, id = `${color}-${Math.random()}`) {
  return { ...card('property', color, 1, [color]), id };
}
function wildcard(colors: PropertyColor[], id = `wild-${Math.random()}`) {
  return { ...card('property', 'Wild', 1, colors), id };
}
function rent(colors: PropertyColor[]) { return card('rent', 'Rent', 0, colors); }
function action(name: keyof typeof ACTION_INFO) {
  return card('action', ACTION_INFO[name].name, ACTION_INFO[name].value, [], name);
}
const zeroRng = () => 0; // deterministic: player 0 always opens
function gameWith(overrides?: Partial<Player>[]): GameState {
  const state = createGame([
    { name: 'You', isBot: false }, { name: 'Maya', isBot: false },
  ], zeroRng);
  state.phase = 'action';
  state.players.forEach((player, index) => {
    Object.assign(player, { hand: [], bank: [], properties: [] }, overrides?.[index]);
  });
  state.deck = [money(1), money(1), money(1)];
  return state;
}
function withProperty(p: Player, color: PropertyColor, count = 1) {
  p.properties.push({ color, cards: Array.from({ length: count }, () => property(color)) });
}

describe('deck and turn structure', () => {
  it('creates the 106-card play deck with the official category counts', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(106);
    expect(new Set(deck.map((c) => c.id)).size).toBe(106);
    expect(deck.filter((c) => c.kind === 'property')).toHaveLength(39);
    expect(deck.filter((c) => c.kind === 'money')).toHaveLength(20);
    expect(deck.filter((c) => c.kind === 'rent')).toHaveLength(13);
    expect(deck.filter((c) => c.kind === 'action')).toHaveLength(34);
  });

  it('deals five cards and draws two at the start of a turn', () => {
    const game = createGame([{ name: 'A', isBot: true }, { name: 'B', isBot: true }], zeroRng);
    expect(game.players.map((p) => p.hand.length)).toEqual([5, 5]);
    expect(game.deck).toHaveLength(96);
    expect(drawTurnCards(game).players[0].hand).toHaveLength(7);
  });

  it('supports five players and draws five after starting with an empty hand', () => {
    const game = createGame(Array.from({ length: 5 }, (_, index) => ({ name: `P${index}`, isBot: true })), zeroRng);
    expect(game.deck).toHaveLength(81);
    game.players[0].hand = [];
    expect(drawTurnCards(game).players[0].hand).toHaveLength(5);
    expect(() => createGame(Array.from({ length: 9 }, (_, index) => ({ name: `P${index}`, isBot: true })))).toThrow();
  });

  it('opens with a randomly chosen player', () => {
    const setups = Array.from({ length: 3 }, (_, index) => ({ name: `P${index}`, isBot: true }));
    const starters = new Set(Array.from({ length: 60 }, () => createGame(setups).firstPlayer));
    expect(starters).toEqual(new Set([0, 1, 2]));
    const game = createGame(setups, () => 0.99);
    expect(game.firstPlayer).toBe(2);
    expect(game.currentPlayer).toBe(2);
    expect(game.lastEvent).toContain('P2 opens the game');
    expect(game.log[game.log.length - 1].text).toContain('P2 opens the game');
  });

  it('closes a round when play returns to the opening player', () => {
    let game = createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: false }, { name: 'C', isBot: false }], () => 0.99);
    expect(game.firstPlayer).toBe(2);
    expect(game.turn).toBe(1);
    game = advanceTurn(game);
    expect(game.currentPlayer).toBe(0);
    expect(game.turn).toBe(1);
    game = advanceTurn(game);
    expect(game.currentPlayer).toBe(1);
    expect(game.turn).toBe(1);
    game = advanceTurn(game);
    expect(game.currentPlayer).toBe(2);
    expect(game.turn).toBe(2);
  });

  it('rejects a command submitted by the wrong player', () => {
    const game = drawTurnCards(createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: false }], zeroRng));
    expect(() => executeCommand(game, { type: 'end_turn' }, 'player-1')).toThrow('not your turn');
    expect(executeCommand(game, { type: 'end_turn' }, 'player-0').currentPlayer).toBe(1);
  });

  it('banks money and limits a player to three plays', () => {
    let game = gameWith([{ hand: [money(1), money(2), money(3)] }]);
    game = bankCard(game, game.players[0].hand[0].id);
    game = bankCard(game, game.players[0].hand[0].id);
    game = bankCard(game, game.players[0].hand[0].id);
    expect(game.playsUsed).toBe(3);
    expect(game.players[0].bank.map((c) => c.value)).toEqual([1, 2, 3]);
    expect(() => bankCard(game, money(4).id)).toThrow();
  });

  it('banks rent cards as cash using their printed value', () => {
    const deck = createDeck();
    const twoColor = deck.find((c) => c.kind === 'rent' && c.colors.length !== COLOR_ORDER.length)!;
    const wild = deck.find((c) => c.kind === 'rent' && c.colors.length === COLOR_ORDER.length)!;
    expect(twoColor.value).toBe(1);
    expect(wild.value).toBe(3);
    const game = gameWith([{ hand: [twoColor] }]);
    const next = bankCard(game, twoColor.id);
    expect(next.players[0].bank.map((c) => c.value)).toEqual([1]);
    expect(next.playsUsed).toBe(1);
  });

  it('banks property cards at their printed value', () => {
    const brown = property('brown');
    const game = gameWith([{ hand: [brown] }]);
    const next = bankCard(game, brown.id);
    expect(next.players[0].bank.map((c) => c.value)).toEqual([1]);
  });

  it('refuses to bank the valueless multicolor wildcard', () => {
    const wild = wildcard(COLOR_ORDER, 'multicolor-wild');
    wild.value = 0;
    const game = gameWith([{ hand: [wild] }]);
    expect(() => bankCard(game, wild.id)).toThrow('no cash value');
  });

  it('uses the printed value of two-color wildcards instead of the higher color', () => {
    const deck = createDeck();
    const lightRail = deck.find((c) => c.kind === 'property' && c.colors.length === 2 && c.colors.includes('lightblue') && c.colors.includes('railroad'))!;
    const greenRail = deck.find((c) => c.kind === 'property' && c.colors.length === 2 && c.colors.includes('green') && c.colors.includes('railroad'))!;
    expect(lightRail.value).toBe(4);
    expect(greenRail.value).toBe(4);
  });

  it('rejects adding a property to an already-complete set', () => {
    const game = gameWith([{ hand: [property('brown')] }]);
    withProperty(game.players[0], 'brown', 2);
    expect(() => playProperty(game, game.players[0].hand[0].id, 'brown')).toThrow('already complete');
  });

  it('plays Pass Go and draws two extra cards', () => {
    const game = gameWith([{ hand: [action('passgo')] }]);
    const next = playPassGo(game, game.players[0].hand[0].id);
    expect(next.players[0].hand).toHaveLength(2);
    expect(next.playsUsed).toBe(1);
    expect(next.discard[0].action).toBe('passgo');
  });

  it('enforces the seven-card end-of-turn limit', () => {
    const game = gameWith([{ hand: Array.from({ length: 9 }, (_, i) => money(i + 1)) }]);
    const limited = endTurn(game);
    expect(limited.phase).toBe('discard');
    let next = discardForLimit(limited, limited.players[0].hand[0].id);
    next = discardForLimit(next, next.players[0].hand[0].id);
    expect(next.players[0].hand).toHaveLength(7);
    expect(next.phase).toBe('action');
    expect(endTurn(next).currentPlayer).toBe(1);
  });
});

describe('properties and rent', () => {
  it('places a two-color wildcard in the selected legal set', () => {
    const game = gameWith([{ hand: [wildcard(['red', 'yellow'])] }]);
    const next = playProperty(game, game.players[0].hand[0].id, 'yellow');
    expect(next.players[0].properties[0].color).toBe('yellow');
    expect(next.players[0].properties[0].cards[0].assignedColor).toBe('yellow');
  });

  it('charges base rent and doubles it using two plays', () => {
    const game = gameWith([{ hand: [rent(['orange']), action('double')] }]);
    withProperty(game.players[0], 'orange', 3);
    let next = startRent(game, game.players[0].hand[0].id, 'orange', 'player-1');
    next = toggleRentDouble(next);
    next = sendRent(next);
    expect(next.interaction).toMatchObject({ type: 'payment', amount: 10 });
    expect(next.playsUsed).toBe(2);
    expect(next.players[0].hand).toHaveLength(0);
  });

  it('adds House and Hotel rent only in the correct order', () => {
    const game = gameWith([{ hand: [action('house'), action('hotel')] }]);
    withProperty(game.players[0], 'green', 3);
    expect(() => playImprovement(game, game.players[0].hand[1].id, 'green')).toThrow();
    const housed = playImprovement(game, game.players[0].hand[0].id, 'green');
    const hotel = housed.players[0].hand.find((c) => c.action === 'hotel')!;
    const completed = playImprovement(housed, hotel.id, 'green');
    expect(rentAmount(completed.players[0].properties[0])).toBe(14);
  });

  it('caps rent at the highest tier when a set holds more cards than the color has properties', () => {
    const game = gameWith([{ hand: [rent(['lightblue']), action('double')] }]);
    withProperty(game.players[0], 'lightblue', 3);
    game.players[0].properties[0].cards.push(wildcard(['lightblue']));
    expect(game.players[0].properties[0].cards).toHaveLength(4);
    expect(rentAmount(game.players[0].properties[0])).toBe(3);
    let next = startRent(game, game.players[0].hand[0].id, 'lightblue', 'player-1');
    next = toggleRentDouble(next);
    next = sendRent(next);
    const interaction = next.interaction;
    if (!interaction || interaction.type !== 'payment') throw new Error('expected a payment interaction');
    expect(interaction.amount).toBe(6);
    expect(Number.isNaN(interaction.amount)).toBe(false);
    expect(interaction.description).toContain('$6M');
  });

  it('prefers an exact combination even when a larger single card exists', () => {
    const game = gameWith([{ bank: [money(1), money(3), money(5)] }]);
    const ids = suggestedPayment(game.players[0], 4);
    expect(ids.map((id) => game.players[0].bank.find((card) => card.id === id)?.value)).toEqual([1, 3]);
  });

  it('suggests an exact payment before overpaying with smaller cards', () => {
    const game = gameWith([{ bank: [money(1), money(2)] }]);
    const ids = suggestedPayment(game.players[0], 2);
    expect(ids).toHaveLength(1);
    expect(game.players[0].bank.find((card) => card.id === ids[0])?.value).toBe(2);
  });

  it('suggests the lowest sufficient combination when there is no exact card', () => {
    const game = gameWith([{ bank: [money(1), money(3), money(5)] }]);
    const ids = suggestedPayment(game.players[0], 6);
    expect(ids.map((id) => game.players[0].bank.find((card) => card.id === id)?.value).sort((a, b) => a! - b!)).toEqual([1, 5]);
  });

  it('moves property used for payment into the creditor property area', () => {
    const game = gameWith([{ hand: [rent(['brown'])] }, {}]);
    withProperty(game.players[0], 'brown', 2);
    const red = property('red');
    withProperty(game.players[1], 'red', 1);
    game.players[1].properties[0].cards = [red];
    let next = startRent(game, game.players[0].hand[0].id, 'brown', 'player-1');
    next = sendRent(next);
    const ids = suggestedPayment(game.players[1], 2);
    next = payInteraction(next, ids);
    expect(next.players[1].properties).toHaveLength(0);
    expect(next.players[0].properties.find((s) => s.color === 'red')?.cards[0].id).toBe(red.id);
    expect(next.players[0].bank.some((c) => c.id === red.id)).toBe(false);
    expect(next.lastTransfers).toEqual([{ cardIds: [red.id], fromId: 'player-1', toId: 'player-0', kind: 'pay' }]);
    expect(next.transferSeq).toBe(1);
  });

  it('moves a wildcard between legal sets without using a play', () => {
    const game = gameWith([{}]);
    const wild = wildcard(['red', 'yellow']);
    game.players[0].properties.push({ color: 'red', cards: [wild] });
    const next = reassignWildcard(game, wild.id, 'yellow');
    expect(next.players[0].properties.some((s) => s.color === 'red')).toBe(false);
    expect(next.players[0].properties[0].color).toBe('yellow');
    expect(next.playsUsed).toBe(0);
  });

  it('queues a two-color rent demand for every opponent', () => {
    const game = createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: false }, { name: 'C', isBot: false }], zeroRng);
    game.phase = 'action';
    game.players.forEach((p) => { p.hand = []; });
    const card = rent(['red', 'yellow']);
    game.players[0].hand.push(card);
    withProperty(game.players[0], 'red', 1);
    let next = startRent(game, card.id, 'red');
    next = sendRent(next);
    expect(next.interaction?.type).toBe('payment');
    expect(next.queuedInteractions).toHaveLength(1);
  });

  it('does not offer valueless multicolor wildcards as payment', () => {
    const game = gameWith([{}]);
    const wild = wildcard(['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue', 'railroad', 'utility']);
    wild.value = 0;
    game.players[0].properties.push({ color: 'brown', cards: [wild] });
    expect(payableCards(game.players[0])).toHaveLength(0);
  });
});

describe('steals and Just Say No', () => {
  it('cancels a Deal Breaker and lets the original actor counter the No', () => {
    const game = gameWith([{ hand: [action('dealbreaker'), action('justsayno')] }, { hand: [action('justsayno')] }]);
    withProperty(game.players[1], 'darkblue', 2);
    let next = playSteal(game, game.players[0].hand[0].id, 'player-1', 'darkblue', game.players[1].properties[0].cards.map((c) => c.id));
    next = playJustSayNo(next, 'player-1');
    expect(next.interaction?.noCount).toBe(1);
    next = playJustSayNo(next, 'player-0');
    expect(next.interaction?.noCount).toBe(2);
    next = allowAction(next);
    expect(completeSets(next.players[0])).toBe(1);
    expect(next.players[1].properties).toHaveLength(0);
  });

  it('names the cancelled action when Just Say No is played', () => {
    const game = gameWith([{ hand: [action('dealbreaker')] }, { hand: [action('justsayno')] }]);
    withProperty(game.players[1], 'darkblue', 2);
    let next = playSteal(game, game.players[0].hand[0].id, 'player-1', 'darkblue', game.players[1].properties[0].cards.map((c) => c.id));
    next = playJustSayNo(next, 'player-1');
    expect(next.log[next.log.length - 1].text).toContain('cancelling');
    expect(next.log[next.log.length - 1].text).toContain('Deal Breaker');
    next = allowAction(next);
    expect(next.log[next.log.length - 1].text).toContain('is void');
  });

  it('prevents Sly Deal from taking a complete set', () => {
    const game = gameWith([{ hand: [action('sly')] }]);
    withProperty(game.players[1], 'pink', 3);
    expect(() => playSteal(game, game.players[0].hand[0].id, 'player-1', 'pink', game.players[1].properties[0].cards.map((c) => c.id))).toThrow();
  });

  it('prevents Forced Deal from taking a property from a complete set', () => {
    const game = gameWith([{ hand: [action('forced')] }]);
    withProperty(game.players[0], 'brown', 1);
    withProperty(game.players[1], 'pink', 3);
    expect(() => playSteal(game, game.players[0].hand[0].id, 'player-1', 'pink', [game.players[1].properties[0].cards[0].id], game.players[0].properties[0].cards[0].id)).toThrow();
  });

  it('swaps properties with Forced Deal', () => {
    const game = gameWith([{ hand: [action('forced')] }]);
    withProperty(game.players[0], 'red', 1);
    withProperty(game.players[1], 'yellow', 1);
    const own = game.players[0].properties[0].cards[0];
    const theirs = game.players[1].properties[0].cards[0];
    let next = playSteal(game, game.players[0].hand[0].id, 'player-1', 'yellow', [theirs.id], own.id);
    next = allowAction(next);
    expect(next.players[0].properties.find((s) => s.color === 'yellow')?.cards[0].id).toBe(theirs.id);
    expect(next.players[1].properties.find((s) => s.color === 'red')?.cards[0].id).toBe(own.id);
    expect(next.lastTransfers).toEqual([
      { cardIds: [theirs.id], fromId: 'player-1', toId: 'player-0', kind: 'steal' },
      { cardIds: [own.id], fromId: 'player-0', toId: 'player-1', kind: 'swap' },
    ]);
    expect(next.transferSeq).toBe(1);
  });

  it('queues every birthday payment', () => {
    const game = createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: false }, { name: 'C', isBot: false }], zeroRng);
    game.phase = 'action';
    game.players.forEach((p) => { p.hand = []; });
    game.players[0].hand.push(action('birthday'));
    const next = playDebtOrBirthday(game, game.players[0].hand[0].id);
    expect(next.interaction?.type).toBe('payment');
    expect(next.queuedInteractions).toHaveLength(1);
  });

  it('charges $2M per opponent with It’s My Birthday', () => {
    const game = createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: false }, { name: 'C', isBot: false }], zeroRng);
    game.phase = 'action';
    game.players.forEach((p) => { p.hand = []; });
    game.players[0].hand.push(action('birthday'));
    const next = playDebtOrBirthday(game, game.players[0].hand[0].id);
    expect(next.interaction).toMatchObject({ type: 'payment', amount: 2 });
  });

  it('charges $5M with Debt Collector', () => {
    const game = gameWith([{ hand: [action('debt')] }]);
    const next = playDebtOrBirthday(game, game.players[0].hand[0].id, 'player-1');
    expect(next.interaction).toMatchObject({ type: 'payment', amount: 5 });
  });

  it('uses the printed bank value of It’s My Birthday', () => {
    const birthday = createDeck().find((c) => c.action === 'birthday')!;
    expect(birthday.value).toBe(2);
  });
});

describe('computer games', () => {
  it('completes full games without invalid bot moves', () => {
    for (let round = 0; round < 6; round++) {
      let game = createGame([
        { name: 'A', isBot: true }, { name: 'B', isBot: true }, { name: 'C', isBot: true },
      ]);
      let steps = 0;
      while (!game.winnerId && steps < 6000) {
        const next = runBotStep(game);
        expect(next).not.toBeNull();
        game = next!;
        steps++;
      }
      expect(game.winnerId).toBeTruthy();
      expect(completeSets(game.players.find((p) => p.id === game.winnerId)!)).toBeGreaterThanOrEqual(3);
      // The opening event survives to the end of the game, so the history panel
      // can show the whole game rather than only its most recent entries.
      expect(game.log[0].text).toContain('The cards are dealt');
    }
  });
});

describe('larger tables', () => {
  it('uses two decks with unique card ids for six or more players', () => {
    const setups = Array.from({ length: 8 }, (_, index) => ({ name: `P${index + 1}`, isBot: true }));
    const game = createGame(setups);
    const all = game.deck.concat(game.discard, ...game.players.flatMap((player) => [...player.hand, ...player.bank, ...player.properties.flatMap((set) => [...set.cards, ...(set.house ? [set.house] : []), ...(set.hotel ? [set.hotel] : [])])]));
    expect(all).toHaveLength(createDeck(2).length);
    expect(new Set(all.map((card) => card.id)).size).toBe(all.length);
  });

  it('deals a five-card opening hand to every seat', () => {
    const game = createGame(Array.from({ length: 6 }, (_, index) => ({ name: `P${index + 1}`, isBot: true })));
    expect(game.players).toHaveLength(6);
    expect(game.players.every((player) => player.hand.length === 5)).toBe(true);
    expect(game.deck).toHaveLength(createDeck(2).length - 6 * 5);
  });
});

describe('computer difficulty', () => {
  it('makes a Just Say No more likely at higher settings', () => {
    expect(SAY_NO_CHANCE.hard.paymentHigh).toBeGreaterThan(SAY_NO_CHANCE.normal.paymentHigh);
    expect(SAY_NO_CHANCE.normal.paymentHigh).toBeGreaterThan(SAY_NO_CHANCE.casual.paymentHigh);
    expect(SAY_NO_CHANCE.hard.other).toBeGreaterThan(SAY_NO_CHANCE.normal.other);
    expect(SAY_NO_CHANCE.normal.other).toBeGreaterThan(SAY_NO_CHANCE.casual.other);
  });

  it('makes steals rarer at casual and never skipped at hard', () => {
    expect(STEAL_SKIP_CHANCE.casual).toBeGreaterThan(STEAL_SKIP_CHANCE.normal);
    expect(STEAL_SKIP_CHANCE.normal).toBeGreaterThan(STEAL_SKIP_CHANCE.hard);
    expect(STEAL_SKIP_CHANCE.hard).toBe(0);
  });
});

describe('leaderboard', () => {
  it('values a win as bank plus properties plus improvements', () => {
    const game = createGame(Array.from({ length: 3 }, (_, index) => ({ name: `P${index + 1}`, isBot: true })));
    const winner = game.players[0];
    const money = { id: 'm1', kind: 'money' as const, name: '$2M', value: 2, colors: [] as PropertyColor[] };
    const property = { id: 'p1', kind: 'property' as const, name: 'Brown', value: 1, colors: ['brown' as PropertyColor] };
    const house = { id: 'h1', kind: 'action' as const, name: 'House', value: 3, colors: [] as PropertyColor[], action: 'house' as const };
    winner.bank = [money];
    winner.properties = [{ color: 'brown' as PropertyColor, cards: [property], house }];
    expect(winValue(winner)).toEqual({ bank: 2, properties: 1, improvements: 3, total: 6 });
  });

  it('stores the cards held at the end and ranks by total value', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    };
    const game = createGame(Array.from({ length: 3 }, (_, index) => ({ name: `P${index + 1}`, isBot: true })));
    game.winnerId = game.players[0].id;
    game.players[0].bank = [{ id: 'm1', kind: 'money', name: '$5M', value: 5, colors: [] }];
    game.players[0].properties = [{ color: 'brown', cards: [{ id: 'p1', kind: 'property', name: 'Brown', value: 1, colors: ['brown'] }] }];

    const first = recordWin(game);
    expect(first).toHaveLength(1);
    expect(first[0].value).toBe(6);
    expect(first[0].cards.map((card) => card.name)).toEqual(['$5M', 'Brown']);

    const game2 = createGame(Array.from({ length: 3 }, (_, index) => ({ name: `P${index + 1}`, isBot: true })));
    game2.winnerId = game2.players[0].id;
    game2.players[0].bank = [{ id: 'm2', kind: 'money', name: '$10M', value: 10, colors: [] }];
    const ranked = recordWin(game2);
    expect(ranked.map((entry) => entry.value)).toEqual([10, 6]);
    expect(loadLeaderboard()).toHaveLength(2);
  });

  it('records who was at the table, separating people from bots', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    };
    const game = createGame([
      { name: 'You', isBot: false },
      { name: 'Bot One', isBot: true },
      { name: 'Bot Two', isBot: true },
    ]);
    game.winnerId = game.players[0].id;
    game.players[0].bank = [{ id: 'm1', kind: 'money', name: '$5M', value: 5, colors: [] }];
    game.players[1].bank = [{ id: 'm2', kind: 'money', name: '$3M', value: 3, colors: [] }];

    const [entry] = recordWin(game);
    expect(entry.roster).toHaveLength(3);
    expect(entry.roster?.map((player) => player.isBot)).toEqual([false, true, true]);
    expect(entry.roster?.filter((player) => player.isBot)).toHaveLength(2);
    expect(entry.roster?.find((player) => player.isWinner)?.name).toBe('You');
    expect(entry.roster?.find((player) => player.name === 'Bot One')?.value).toBe(3);
  });

  it('only counts a set as complete at its own colour size', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    };
    const game = createGame(Array.from({ length: 2 }, (_, index) => ({ name: `P${index + 1}`, isBot: true })));
    game.winnerId = game.players[0].id;
    // Lightblue needs three cards; two must not count as a set.
    game.players[0].properties = [{
      color: 'lightblue',
      cards: [
        { id: 'l1', kind: 'property', name: 'Lightblue', value: 1, colors: ['lightblue'] },
        { id: 'l2', kind: 'property', name: 'Lightblue', value: 1, colors: ['lightblue'] },
      ],
    }];
    expect(recordWin(game)[0].sets).toBe(0);
  });
});

describe('holdings summary', () => {
  it('collapses repeated cards into counted groups', () => {
    const summary = summarizeHoldings([
      { name: '$1M', value: 1, kind: 'money' },
      { name: '$1M', value: 1, kind: 'money' },
      { name: '$5M', value: 5, kind: 'money' },
      { name: 'Brown', value: 1, kind: 'property' },
      { name: 'Brown', value: 1, kind: 'property' },
      { name: 'Forced Deal', value: 3, kind: 'action' },
      { name: 'Forced Deal', value: 3, kind: 'action' },
      { name: 'Forced Deal', value: 3, kind: 'action' },
    ]);
    expect(summary.bank).toEqual([{ name: '$5M', value: 5, count: 1, total: 5 }, { name: '$1M', value: 1, count: 2, total: 2 }]);
    expect(summary.properties).toEqual([{ name: 'Brown', value: 1, count: 2, total: 2 }]);
    expect(summary.actions).toEqual([{ name: 'Forced Deal', value: 3, count: 3, total: 9 }]);
  });

  it('orders groups by total value so the biggest cards lead', () => {
    const summary = summarizeHoldings([
      { name: '$1M', value: 1, kind: 'money' },
      { name: '$10M', value: 10, kind: 'money' },
      { name: '$2M', value: 2, kind: 'money' },
    ]);
    expect(summary.bank.map((group) => group.name)).toEqual(['$10M', '$2M', '$1M']);
  });

  it('returns empty groups rather than inventing cards', () => {
    expect(summarizeHoldings([])).toEqual({ bank: [], properties: [], actions: [] });
  });
});

describe('opponent hand setting', () => {
  it('reveals opponent card names by default', () => {
    expect(DEFAULT_SETTINGS.revealOpponentHands).toBe(true);
  });

  it('reads a saved setting, and ignores a stored value of the wrong type', () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    };
    store.set('deal-house-settings', JSON.stringify({ difficulty: 'hard', botSpeed: 'fast', revealOpponentHands: false }));
    expect(loadSettings().revealOpponentHands).toBe(false);
    store.set('deal-house-settings', JSON.stringify({ difficulty: 'normal', botSpeed: 'normal', revealOpponentHands: 'yes' }));
    expect(loadSettings().revealOpponentHands).toBe(true);
  });
});
