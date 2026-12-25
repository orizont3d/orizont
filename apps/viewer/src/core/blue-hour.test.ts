import { describe, expect, it } from 'vitest';
import { sunlitAbove } from './blue-hour';

describe('the blue hour: only the tops of the tallest towers in the sun', () => {
  it('lights everything while the sun is above the apparent horizon', () => {
    expect(sunlitAbove(2)).toBe(0);
    expect(sunlitAbove(-0.5)).toBe(0);
  });

  it('raises the sunlit line fast as the sun sinks: ~30 m, ~240 m, ~1 km', () => {
    expect(sunlitAbove(-0.75)!).toBeGreaterThan(25);
    expect(sunlitAbove(-0.75)!).toBeLessThan(40);
    expect(sunlitAbove(-1.07)!).toBeGreaterThan(220);
    expect(sunlitAbove(-1.07)!).toBeLessThan(260);
    expect(sunlitAbove(-1.6)!).toBeGreaterThan(1000);
    expect(sunlitAbove(-6)).toBeNull();
  });
});
