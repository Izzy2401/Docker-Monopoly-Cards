import type { Card, GameState } from './game/types';
import { PROPERTIES } from './game/constants';

export interface LeaderboardCard {
  name: string;
  value: number;
  kind: Card['kind'];
}

/** One seat at the table when the win was recorded. */
export interface LeaderboardRosterEntry {
  name: string;
  isBot: boolean;
  /** Bank + property + improvement value at the end of the game. */
  value: number;
  sets: number;
  isWinner: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  /** Bank + property + improvement value at the moment of winning. */
  value: number;
  bank: number;
  properties: number;
  improvements: number;
  sets: number;
  players: number;
  /** Everyone seated at the table. Absent on wins recorded before rosters were stored. */
  roster?: LeaderboardRosterEntry[];
  at: number;
  /** The winner's table at the end, so a win can be recalled in full. */
  cards: LeaderboardCard[];
}

const STORAGE_KEY = 'deal-house-leaderboard';
const LIMIT = 25;

function propertyValue(player: GameState['players'][number]) {
  return player.properties.reduce((sum, set) => sum + set.cards.reduce((inner, card) => inner + card.value, 0), 0);
}

function improvementValue(player: GameState['players'][number]) {
  return player.properties.reduce((sum, set) => sum + (set.house?.value ?? 0) + (set.hotel?.value ?? 0), 0);
}

export function winValue(player: GameState['players'][number]) {
  const bank = player.bank.reduce((sum, card) => sum + card.value, 0);
  const properties = propertyValue(player);
  const improvements = improvementValue(player);
  return { bank, properties, improvements, total: bank + properties + improvements };
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as LeaderboardEntry[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveLeaderboard(entries: LeaderboardEntry[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, LIMIT))); } catch { /* storage unavailable */ }
}

export function clearLeaderboard() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
}

/** Records a finished game and returns the updated board, or null if it was not a win. */
export function recordWin(game: GameState): LeaderboardEntry[] {
  if (!game.winnerId) return loadLeaderboard();
  const winner = game.players.find((player) => player.id === game.winnerId);
  if (!winner) return loadLeaderboard();
  const totals = winValue(winner);
  const cards: LeaderboardCard[] = [
    ...winner.bank.map((card) => ({ name: card.name, value: card.value, kind: card.kind })),
    ...winner.properties.flatMap((set) => [
      ...set.cards.map((card) => ({ name: card.name, value: card.value, kind: card.kind })),
      ...(set.house ? [{ name: set.house.name, value: set.house.value, kind: set.house.kind }] : []),
      ...(set.hotel ? [{ name: set.hotel.name, value: set.hotel.value, kind: set.hotel.kind }] : []),
    ]),
  ];
  const entry: LeaderboardEntry = {
    id: `win-${Date.now()}-${winner.id}`,
    name: winner.name,
    value: totals.total,
    bank: totals.bank,
    properties: totals.properties,
    improvements: totals.improvements,
    sets: winner.properties.filter((set) => set.cards.length >= PROPERTIES[set.color].size).length,
    players: game.players.length,
    roster: game.players.map((player) => ({
      name: player.name,
      isBot: player.isBot,
      value: winValue(player).total,
      sets: player.properties.filter((set) => set.cards.length >= PROPERTIES[set.color].size).length,
      isWinner: player.id === winner.id,
    })),
    at: Date.now(),
    cards,
  };
  const next = [...loadLeaderboard(), entry].sort((a, b) => b.value - a.value).slice(0, LIMIT);
  saveLeaderboard(next);
  return next;
}
