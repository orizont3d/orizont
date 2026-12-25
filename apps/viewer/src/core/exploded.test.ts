import { describe, expect, it } from 'vitest';
import { EXPLODED, explodedAt } from './exploded';

describe('the city in layers', () => {
  it('starts together, rises apart, holds, settles back, and repeats', () => {
    const c = EXPLODED.cycle;
    expect(explodedAt(EXPLODED, 0)).toBe(0);
    expect(explodedAt(EXPLODED, c * 0.2)).toBeGreaterThan(0);
    expect(explodedAt(EXPLODED, c * 0.2)).toBeLessThan(1);
    expect(explodedAt(EXPLODED, c * 0.5)).toBe(1);
    expect(explodedAt(EXPLODED, c * 0.9)).toBeLessThan(1);
    expect(explodedAt(EXPLODED, c * 1.5)).toBe(explodedAt(EXPLODED, c * 0.5));
  });
  it('stays apart without a cycle', () => {
    expect(explodedAt({ cycle: 0 }, 3)).toBe(1);
  });
});
