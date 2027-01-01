import type { ActionName, Card, CardKind, PropertyColor } from './types';

export const PROPERTIES: Record<PropertyColor, { name: string; size: number; color: string; dark: string; rent: number[]; value: number; improvements: boolean }> = {
  brown: { name: 'Brown', size: 2, color: '#8a5738', dark: '#58351f', rent: [1, 2], value: 1, improvements: true },
  lightblue: { name: 'Light Blue', size: 3, color: '#85c9d4', dark: '#376d78', rent: [1, 2, 3], value: 1, improvements: true },
  pink: { name: 'Pink', size: 3, color: '#d47d9b', dark: '#873b59', rent: [1, 2, 4], value: 1, improvements: true },
  orange: { name: 'Orange', size: 3, color: '#e69a55', dark: '#985322', rent: [1, 3, 5], value: 1, improvements: true },
  red: { name: 'Red', size: 3, color: '#d9665c', dark: '#8c342e', rent: [2, 4, 6], value: 2, improvements: true },
  yellow: { name: 'Yellow', size: 3, color: '#e6c75c', dark: '#8e7221', rent: [2, 4, 6], value: 2, improvements: true },
  green: { name: 'Green', size: 3, color: '#5b9b71', dark: '#2e5e3f', rent: [2, 4, 7], value: 2, improvements: true },
  darkblue: { name: 'Dark Blue', size: 2, color: '#537da9', dark: '#2d4c70', rent: [3, 8], value: 4, improvements: true },
  railroad: { name: 'Railroads', size: 4, color: '#4b5159', dark: '#252b31', rent: [1, 2, 3, 4], value: 2, improvements: false },
  utility: { name: 'Utilities', size: 2, color: '#a59aca', dark: '#625786', rent: [1, 2], value: 2, improvements: false },
};

export const COLOR_ORDER = Object.keys(PROPERTIES) as PropertyColor[];

export const ACTION_INFO: Record<ActionName, { name: string; value: number; description: string }> = {
  dealbreaker: { name: 'Deal Breaker', value: 5, description: 'Take a complete property set from another player.' },
  sly: { name: 'Sly Deal', value: 3, description: 'Steal one property from an incomplete set.' },
  forced: { name: 'Forced Deal', value: 3, description: 'Swap one of your properties for an opponent’s property.' },
  debt: { name: 'Debt Collector', value: 3, description: 'Collect $5M from a player.' },
  birthday: { name: "It's My Birthday", value: 2, description: 'Collect $2M from every other player.' },
  passgo: { name: 'Pass Go', value: 1, description: 'Draw two extra cards. Still counts as one play.' },
  double: { name: 'Double the Rent', value: 1, description: 'Double a rent charge before sending the demand.' },
  house: { name: 'House', value: 3, description: 'Add $3M rent to a complete set (not railroads or utilities).' },
  hotel: { name: 'Hotel', value: 4, description: 'Add $4M rent after a House. One House and Hotel per set.' },
  justsayno: { name: 'Just Say No', value: 4, description: 'Cancel an action against you. Can be countered by another No.' },
};

const moneyCounts: Array<[number, number]> = [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]];
const actionCounts: Array<[ActionName, number]> = [
  ['dealbreaker', 2], ['sly', 3], ['forced', 3], ['debt', 3], ['birthday', 3],
  ['passgo', 10], ['double', 2], ['house', 3], ['hotel', 2], ['justsayno', 3],
];

const propertyColors: Array<[PropertyColor, number]> = [
  ['brown', 2], ['lightblue', 3], ['pink', 3], ['orange', 3], ['red', 3],
  ['yellow', 3], ['green', 3], ['darkblue', 2], ['railroad', 4], ['utility', 2],
];

// Printed cash values for the two-color wildcards. These are fixed per card and do
// not follow either color's property value (e.g. Light Blue/Railroad prints $4M).
const wildcards: Array<[PropertyColor[], number, number]> = [
  [['pink', 'orange'], 2, 2], [['lightblue', 'brown'], 1, 1], [['lightblue', 'railroad'], 4, 1],
  [['darkblue', 'green'], 4, 1], [['railroad', 'green'], 4, 1], [['red', 'yellow'], 3, 2],
  [['railroad', 'utility'], 2, 1], [COLOR_ORDER, 0, 2],
];

const rents: Array<[PropertyColor[], number]> = [
  [['pink', 'orange'], 2], [['railroad', 'utility'], 2], [['green', 'darkblue'], 2],
  [['brown', 'lightblue'], 2], [['red', 'yellow'], 2], [COLOR_ORDER, 3],
];

export function createDeck(multiplier = 1): Card[] {
  const cards: Card[] = [];
  let id = 0;
  const nextId = () => `card-${++id}`;
  for (let copy = 0; copy < multiplier; copy++) createDeckInto(cards, nextId);
  return cards;
}

function createDeckInto(cards: Card[], nextId: () => string): void {
  const add = (kind: CardKind, name: string, value: number, colors: PropertyColor[] = [], action?: ActionName) => {
    cards.push({ id: nextId(), kind, name, value, colors, action });
  };

  for (const [color, count] of propertyColors) {
    for (let i = 0; i < count; i++) add('property', PROPERTIES[color].name, PROPERTIES[color].value, [color]);
  }
  for (const [colors, value, count] of wildcards) {
    const name = colors.length === COLOR_ORDER.length ? 'Multicolor Wild' : colors.map((c) => PROPERTIES[c].name).join(' / ');
    for (let i = 0; i < count; i++) add('property', name, value, colors);
  }
  for (const [value, count] of moneyCounts) {
    for (let i = 0; i < count; i++) add('money', `$${value}M`, value);
  }
  for (const [colors, count] of rents) {
    const name = colors.length === COLOR_ORDER.length ? 'Any Rent' : colors.map((c) => PROPERTIES[c].name).join(' / ');
    // Rent cards carry cash value and may be banked like money (two-color = $1M, wild = $3M).
    const value = colors.length === COLOR_ORDER.length ? 3 : 1;
    for (let i = 0; i < count; i++) add('rent', `${name} Rent`, value, colors);
  }
  for (const [action, count] of actionCounts) {
    for (let i = 0; i < count; i++) add('action', ACTION_INFO[action].name, ACTION_INFO[action].value, [], action);
  }
}

// Eight seats: enough for two shuffled decks at a busy table.
export const PLAYER_COLORS = ['#e7b85c', '#d9684a', '#71a88a', '#7898c5', '#c98a3f', '#a06bb5', '#5fb0a5', '#d98bb0'];
