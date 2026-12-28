import { describe, expect, it } from 'vitest';
import { runBotStep } from './ai';
import { createGame } from './engine';

describe('computer turn limits', () => {
  it('never allows more than three plays or decrements the counter within a turn', () => {
    for (let round = 0; round < 32; round++) {
      const playerCount = 2 + (round % 4);
      let state = createGame(Array.from({ length: playerCount }, (_, index) => ({ name: `Player ${index}`, isBot: true })));
      let previous = state;
      let steps = 0;
      while (!state.winnerId && steps < 6000) {
        const next = runBotStep(state);
        expect(next).not.toBeNull();
        state = next!;
        expect(state.playsUsed).toBeGreaterThanOrEqual(0);
        expect(state.playsUsed).toBeLessThanOrEqual(3);
        const previousTurn = `${previous.turn}:${previous.currentPlayer}`;
        const nextTurn = `${state.turn}:${state.currentPlayer}`;
        if (previousTurn === nextTurn) {
          expect(state.playsUsed).toBeGreaterThanOrEqual(previous.playsUsed);
        } else if (state.phase !== 'gameover') {
          expect(state.playsUsed).toBe(0);
        }
        previous = state;
        steps++;
      }
      expect(state.winnerId).toBeTruthy();
    }
  });
});
