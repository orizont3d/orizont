import { describe, expect, it } from 'vitest';
import { differingSpan, ringStray } from './row-span';

const row = (n: number, f: (x: number) => [number, number, number]) => { const d = new Uint8ClampedArray(n * 4); for (let x = 0; x < n; x++) { const [r, g, b] = f(x); d[x * 4] = r; d[x * 4 + 1] = g; d[x * 4 + 2] = b; d[x * 4 + 3] = 255; } return d; };

describe('the hand-over checked on the composed frame', () => {
  it('finds the globe\'s span over the sky and the ring\'s stray from it', () => {
    const sky = row(400, (x) => (x % 13 === 0 ? [240, 240, 240] : [6, 8, 12]));
    // A disc of radius 60 about 200, a navy fill; the ring outside it the sky itself.
    const frame = row(400, (x) => (Math.abs(x - 200) < 60 ? [20, 40, 70] : x % 13 === 0 ? [240, 240, 240] : [6, 8, 12]));
    expect(differingSpan(frame, sky)).toEqual({ left: 141, right: 259 });
    expect(ringStray(frame, sky, 200, 63, 90)).toBe(0);
    // A faint halo on the ring strays.
    const halo = row(400, (x) => (Math.abs(x - 200) < 60 ? [20, 40, 70] : Math.abs(x - 200) < 85 ? [30, 32, 40] : x % 13 === 0 ? [240, 240, 240] : [6, 8, 12]));
    expect(ringStray(halo, sky, 200, 63, 90)).toBeGreaterThan(40);
    // The sky itself: no span.
    expect(differingSpan(sky, sky)).toBeNull();
    // Tiny noise under the threshold is not a globe.
    expect(differingSpan(row(400, (x) => (x % 13 === 0 ? [242, 238, 241] : [8, 8, 12])), sky)).toBeNull();
  });
});
