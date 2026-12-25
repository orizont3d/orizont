import { describe, expect, it } from 'vitest';
import { frameStats, perfBuild } from './perf';

describe('&perf=1', () => {
  it('a second\'s frame times: mean, P95, max', () => {
    const s = frameStats([...Array.from({ length: 19 }, () => 16), 100]);
    expect(s.n).toBe(20); expect(s.max).toBe(100); expect(s.p95).toBe(100); expect(s.mean).toBeCloseTo(20.2, 6);
    expect(frameStats([])).toEqual({ mean: 0, p95: 0, max: 0, n: 0 });
  });
  it('without the flag a build runs as it is, untimed', () => {
    expect(perfBuild('x', () => 42)).toBe(42);
  });
});
