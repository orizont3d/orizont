// The relief lifted on the draped steps, on the clip's clock; none off them.
import { describe, expect, it } from 'vitest';
import { terrainLiftAt } from './terrain-lift';

const s = { steps: [{ duration: 3 }, { duration: 5, fx: { terrainLift: { factor: 1.7, seconds: 1.4, delay: 0.3 } } }, { duration: 2 }] } as never;
describe('the relief lifted on a step', () => {
  it('null off the step; 1 before the delay; eased to the factor; the factor to the step\'s end', () => {
    expect(terrainLiftAt(s, 1)).toBeNull();
    expect(terrainLiftAt(s, 3.2)).toBe(1);
    expect(terrainLiftAt(s, 4)).toBeCloseTo(1.35, 9);
    expect(terrainLiftAt(s, 7.5)).toBeCloseTo(1.7, 9);
    expect(terrainLiftAt(s, 8.5)).toBeNull();
  });
});
