import { describe, expect, it } from 'vitest';
import { BURST_S, burstAt } from './zoom-burst';

describe('the zoom burst on the descent', () => {
  it('lasts about half a second, fading in and out, the streaks sliding outwards', () => {
    expect(burstAt(-0.1)).toEqual([]);
    expect(burstAt(BURST_S + 0.01)).toEqual([]);
    const a = burstAt(0.1), b = burstAt(0.4);
    expect(a).toHaveLength(48);
    expect(b[0].from).toBeGreaterThan(a[0].from);
    expect(Math.max(...burstAt(BURST_S / 2).map((s) => s.alpha))).toBeGreaterThan(Math.max(...burstAt(0.02).map((s) => s.alpha)));
  });
});
