import { describe, expect, it } from 'vitest';
import { deckVeil } from './cloud-veil';

describe('through the clouds (#248)', () => {
  it('is clear above and below the deck, white inside it, soft at its faces', () => {
    expect(deckVeil(10000, 1500, 600, 0.8)).toBe(0); // the globe's landing, high above
    expect(deckVeil(400, 1500, 600, 0.8)).toBe(0); // the street
    const inside = deckVeil(1500, 1500, 600, 0.8);
    expect(inside).toBeGreaterThan(0.7);
    expect(inside).toBeLessThanOrEqual(0.9);
    const face = deckVeil(1800, 1500, 600, 0.8), out = deckVeil(1860, 1500, 600, 0.8);
    expect(face).toBeGreaterThan(out);
    expect(out).toBeGreaterThan(0);
    expect(deckVeil(1950, 1500, 600, 0.8)).toBe(0);
  });

  it('follows the real coverage and never hides the map', () => {
    expect(deckVeil(1500, 1500, 600, 0)).toBe(0);
    expect(deckVeil(1500, 1500, 600, 0.2)).toBeLessThan(deckVeil(1500, 1500, 600, 1));
    expect(deckVeil(1500, 1500, 600, 1)).toBeLessThanOrEqual(0.9);
  });
});
