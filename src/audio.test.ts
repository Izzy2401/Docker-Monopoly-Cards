import { describe, expect, it } from 'vitest';
import { rentBand } from './audio';

describe('rent sound ladder', () => {
  it('gives small rent the anticlimactic "bruh"', () => {
    expect(rentBand(1)).toBe('bruh');
    expect(rentBand(2)).toBe('bruh');
  });

  it('gives mid rent a ka-ching', () => {
    expect(rentBand(3)).toBe('ka-ching');
    expect(rentBand(4)).toBe('ka-ching');
  });

  it('gives big rent an air horn', () => {
    expect(rentBand(5)).toBe('air-horn');
    expect(rentBand(6)).toBe('air-horn');
  });

  it('gives huge rent a fanfare', () => {
    expect(rentBand(7)).toBe('fanfare');
    expect(rentBand(12)).toBe('fanfare');
  });

  it('treats a missing amount as the smallest case rather than crashing', () => {
    expect(rentBand(0)).toBe('bruh');
    expect(rentBand(-3)).toBe('bruh');
  });
});
