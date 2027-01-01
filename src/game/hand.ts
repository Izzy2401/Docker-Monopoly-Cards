import { COLOR_ORDER } from './constants';
import type { Card } from './types';

/**
 * The order cards are grouped in on screen: properties first (so a set builds up
 * left to right), then rents, then cash, then action cards.
 */
const KIND_ORDER: Record<Card['kind'], number> = { property: 0, rent: 1, money: 2, action: 3 };

function colorIndex(card: Card): number {
  const first = card.colors[0];
  if (!first) return COLOR_ORDER.length;
  const index = COLOR_ORDER.indexOf(first);
  return index < 0 ? COLOR_ORDER.length : index;
}

/** Wildcards are worth more spread thin, so they sit after the plain properties. */
function sortKey(card: Card): [number, number, number, number, string] {
  return [
    KIND_ORDER[card.kind],
    card.kind === 'property' && card.colors.length > 1 ? 1 : 0,
    colorIndex(card),
    card.kind === 'money' ? card.value : 0,
    card.name,
  ];
}

/**
 * Returns a copy of the hand with similar cards grouped together.
 * The engine's own array is left untouched, so draws, plays and discards are
 * unaffected - this is purely how the hand is laid out on screen.
 */
export function groupHand(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const left = sortKey(a);
    const right = sortKey(b);
    for (let index = 0; index < left.length; index++) {
      if (left[index] < right[index]) return -1;
      if (left[index] > right[index]) return 1;
    }
    return a.id.localeCompare(b.id);
  });
}
