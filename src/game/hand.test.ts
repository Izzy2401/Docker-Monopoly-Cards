import { describe, expect, it } from 'vitest';
import { groupHand } from './hand';
import type { Card, PropertyColor } from './types';

function property(id: string, color: PropertyColor, colors: PropertyColor[] = [color]): Card {
  return { id, kind: 'property', name: color, value: 1, colors };
}
function money(id: string, value: number): Card {
  return { id, kind: 'money', name: `$${value}M`, value, colors: [] };
}
function rent(id: string, colors: PropertyColor[]): Card {
  return { id, kind: 'rent', name: `${colors.join('/')} Rent`, value: 1, colors };
}
function action(id: string, name: string): Card {
  return { id, kind: 'action', name, value: 1, colors: [] };
}

describe('groupHand', () => {
  it('puts properties before rents, money and actions', () => {
    const hand = [money('m1', 2), action('a1', 'Debt Collector'), property('p1', 'brown'), rent('r1', ['red', 'yellow'])];
    expect(groupHand(hand).map((card) => card.id)).toEqual(['p1', 'r1', 'm1', 'a1']);
  });

  it('keeps same-colour properties together in colour order', () => {
    const hand = [
      property('d1', 'darkblue'),
      property('b1', 'brown'),
      property('d2', 'darkblue'),
      property('b2', 'brown'),
      property('l1', 'lightblue'),
    ];
    expect(groupHand(hand).map((card) => card.id)).toEqual(['b1', 'b2', 'l1', 'd1', 'd2']);
  });

  it('places wildcards after the plain properties', () => {
    const wild = property('w1', 'brown', ['brown', 'lightblue']);
    const hand = [wild, property('b1', 'brown'), property('b2', 'brown')];
    expect(groupHand(hand).map((card) => card.id)).toEqual(['b1', 'b2', 'w1']);
  });

  it('orders money by ascending value', () => {
    const hand = [money('m5', 5), money('m1', 1), money('m3', 3)];
    expect(groupHand(hand).map((card) => card.id)).toEqual(['m1', 'm3', 'm5']);
  });

  it('orders action cards alphabetically', () => {
    const hand = [action('a3', 'Sly Deal'), action('a1', 'Debt Collector'), action('a2', 'Forced Deal')];
    expect(groupHand(hand).map((card) => card.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('does not mutate the hand it was given', () => {
    const hand = [money('m1', 2), property('p1', 'brown'), action('a1', 'Debt Collector')];
    const before = hand.map((card) => card.id);
    groupHand(hand);
    expect(hand.map((card) => card.id)).toEqual(before);
  });

  it('is stable for identical cards, so the fan does not reshuffle every render', () => {
    const a = property('p1', 'brown');
    const b = property('p2', 'brown');
    expect(groupHand([a, b]).map((card) => card.id)).toEqual(['p1', 'p2']);
    expect(groupHand([b, a]).map((card) => card.id)).toEqual(['p1', 'p2']);
  });
});
