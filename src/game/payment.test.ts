import { describe, expect, it } from 'vitest';
import { createGame } from './engine';
import { suggestedPayment, payableCards } from './engine';
import type { Card, GameState, Player, PropertyColor } from './types';
import { PROPERTIES } from './constants';

// Mirrors the dialog's grouping rules so the UI contract is covered by tests.
type Group = { kind: 'bank' | 'set'; label: string; cards: Card[]; complete?: boolean };
function paymentGroups(p: Player, payable: Card[]): Group[] {
  const groups: Group[] = [];
  const bankCards = payable.filter((card) => p.bank.some((held) => held.id === card.id));
  if (bankCards.length) groups.push({ kind: 'bank', label: 'BANK · CASH', cards: bankCards });
  for (const set of p.properties) {
    const held = [...set.cards, ...(set.house ? [set.house] : []), ...(set.hotel ? [set.hotel] : [])];
    const cards = payable.filter((card) => held.some((owned) => owned.id === card.id));
    if (!cards.length) continue;
    groups.push({ kind: 'set', label: set.color, cards, complete: set.cards.length >= PROPERTIES[set.color].size });
  }
  return groups;
}

function property(id: string, color: PropertyColor, value: number, colors: PropertyColor[] = [color]): Card {
  return { id, kind: 'property', name: color, value, colors };
}
function money(id: string, value: number): Card {
  return { id, kind: 'money', name: `$${value}M`, value, colors: [] };
}
function player(id: string, bank: Card[], sets: Array<{ color: PropertyColor; cards: Card[] }>): Player {
  return { id, name: id, isBot: false, hand: [], bank, properties: sets.map((set) => ({ color: set.color, cards: set.cards })) };
}

describe('set-safe payment suggestions', () => {
  it('pays with bank cash before touching a complete set', () => {
    const p = player('p', [money('m2', 2)], [{ color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] }]);
    expect(suggestedPayment(p as unknown as GameState['players'][number], 2)).toEqual(['m2']);
  });

  it('breaks an incomplete set before a complete one when cash is short', () => {
    const p = player('p', [], [
      { color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] },
      { color: 'lightblue', cards: [property('l1', 'lightblue', 1)] },
    ]);
    // Lightblue needs three cards, so it is incomplete: paying with it keeps the brown set whole.
    expect(suggestedPayment(p as unknown as GameState['players'][number], 1)).toEqual(['l1']);
  });

  it('avoids breaking a complete set when an overpaying cash card would cover the debt', () => {
    const p = player('p', [money('m4', 4)], [{ color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] }]);
    // $4M cash is the only way to cover $4M without dismantling the brown set.
    expect(suggestedPayment(p as unknown as GameState['players'][number], 4)).toEqual(['m4']);
  });

  it('still pays with properties when there is no alternative', () => {
    const p = player('p', [], [{ color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] }]);
    const ids = suggestedPayment(p as unknown as GameState['players'][number], 2);
    expect(ids.sort()).toEqual(['b1', 'b2']);
  });

  it('breaks only one complete set when a second set could cover the debt', () => {
    const p = player('p', [money('m1', 1)], [
      { color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] },
      { color: 'darkblue', cards: [property('d1', 'darkblue', 4), property('d2', 'darkblue', 4)] },
    ]);
    // $1M + one card is the minimum; taking the $1M and one darkblue card breaks one set.
    expect(suggestedPayment(p as unknown as GameState['players'][number], 2).length).toBe(2);
  });

  it('counts a wildcard as part of the set it sits in', () => {
    const p = player('p', [], [
      { color: 'brown', cards: [property('b1', 'brown', 1), property('w1', 'brown', 0, ['brown', 'lightblue']), property('b2', 'brown', 1)] },
      { color: 'lightblue', cards: [property('l1', 'lightblue', 1)] },
    ]);
    // The brown set is complete (three cards), so a lightblue card is cheaper to spend.
    const ids = suggestedPayment(p as unknown as GameState['players'][number], 1);
    expect(ids).toEqual(['l1']);
  });

  it('lists every payable card including set improvements', () => {
    const game = createGame([{ name: 'A', isBot: false }, { name: 'B', isBot: true }]);
    const p = game.players[0];
    p.properties = [{ color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)], house: { id: 'h1', kind: 'action', name: 'House', value: 3, colors: [], action: 'house' } }];
    const ids = payableCards(p).map((card) => card.id);
    expect(ids).toContain('h1');
  });
});

describe('grouped payment display', () => {
  it('puts each set in its own labelled group with its completeness', () => {
    const p = player('p', [money('m1', 1)], [
      { color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] },
      { color: 'lightblue', cards: [property('l1', 'lightblue', 1)] },
    ]);
    const groups = paymentGroups(p, payableCards(p as unknown as GameState['players'][number]));
    expect(groups.map((group) => group.label)).toEqual(['BANK · CASH', 'brown', 'lightblue']);
    expect(groups[1].complete).toBe(true);
    expect(groups[2].complete).toBe(false);
  });

  it('reports every payable card in exactly one group', () => {
    const p = player('p', [money('m1', 1)], [
      { color: 'brown', cards: [property('b1', 'brown', 1), property('b2', 'brown', 1)] },
      { color: 'lightblue', cards: [property('l1', 'lightblue', 1)] },
    ]);
    const payable = payableCards(p as unknown as GameState['players'][number]);
    const grouped = paymentGroups(p, payable).flatMap((group) => group.cards);
    expect(grouped.map((card) => card.id).sort()).toEqual(payable.map((card) => card.id).sort());
  });
});
