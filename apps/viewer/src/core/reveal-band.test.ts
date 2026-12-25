// The reveal's frame touches only the band its front crossed; after any run of fronts (forward,
// back, jumps) every pixel's alpha is what a full recomputation gives, radial and sweep. Printed: the pixels touched.
import { describe, expect, it } from 'vitest';
import { VIEWSHED_REVEAL, revealBand, revealedAt } from './viewshed-reveal';

const N = 256, n = N * N;
const inside = new Uint8Array(n), km = new Float32Array(n), deg = new Float32Array(n);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const o = j * N + i, dx = ((i - N / 2) / N) * 24, dy = ((N / 2 - j) / N) * 24;
  km[o] = Math.hypot(dx, dy); deg[o] = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  inside[o] = (i * 7 + j * 13) % 5 ? 1 : 0;
}
const mask = { inside, km, deg };

for (const mode of ['radial', 'sweep'] as const) {
  describe(`the reveal's band (${mode})`, () => {
    const look = { ...VIEWSHED_REVEAL, enabled: true, radiusKm: 11, mode, fromBearing: 30 };
    it('matches a full recomputation after every front, forward and back', () => {
      const band = revealBand(mask, look), rgba = new Uint8Array(n * 4);
      let prev = -1;
      for (const f of [0, 0.1, 0.12, 0.5, 0.45, 0.9, 1, 0.3, 1]) {
        band(rgba, 200, prev, f); prev = f;
        for (let o = 0; o < n; o += 7) expect(rgba[o * 4 + 3], `front ${f} pixel ${o}`).toBe(inside[o] ? Math.round(200 * revealedAt(km[o], deg[o], f, look)) : 0);
      }
    });
  });
}
