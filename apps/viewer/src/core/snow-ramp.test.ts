import { describe, expect, it } from 'vitest';
import { crownShare, roofShare, snowRampAt } from './snow-ramp';

const clip = { steps: [{ duration: 5, fx: {} }, { duration: 8, fx: { snow: { cover: 'on', ramp: 6 } } }, { duration: 8, fx: { snow: { cover: 'on', ramp: 6 } } }] } as never;
describe('the snow that gathers on the clip clock', () => {
  it('is 0 before winter, rises smoothly over the ramp, then stays on the later steps', () => {
    expect(snowRampAt(clip, 2)).toBe(0);
    expect(snowRampAt(clip, 5)).toBe(0);
    const mid = snowRampAt(clip, 8)!; expect(mid).toBeGreaterThan(0.3); expect(mid).toBeLessThan(0.7);
    expect(snowRampAt(clip, 11)).toBe(1);
    expect(snowRampAt(clip, 18)).toBe(1);
  });
  it('never jumps between two frames at 60 fps', () => {
    let last = 0; for (let t = 0; t <= 21; t += 1 / 60) { const v = snowRampAt(clip, t)!; expect(Math.abs(v - last)).toBeLessThan(0.01); last = v; }
  });
  it('the roofs first, the crowns after', () => {
    expect(roofShare(0.4)).toBeGreaterThan(crownShare(0.4));
    expect(roofShare(1)).toBe(1); expect(crownShare(1)).toBe(1); expect(crownShare(0.2)).toBe(0);
  });
  it('null when no step ramps it', () => { expect(snowRampAt({ steps: [{ duration: 5, fx: {} }] } as never, 3)).toBeNull(); });
});
