import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./god-rays-layer.ts', import.meta.url), 'utf8');
describe('god rays at a cut', () => {
  it('the bright-sky source only above the horizon line under the Sun', () => {
    expect(src).toContain('smoothstep(uHorizon - 0.01, uHorizon + 0.02, vUv.y)');
    expect(src).toContain('sun.azimuth, 0)');
  });
  it('after a jump of more than 300 m, nothing added until the view\'s tiles are in (a ride is not a cut)', () => {
    expect(src).toMatch(/distanceTo\([^)]*\) > 300\) this\.waitTiles = true/);
    expect(src).toContain('if (this.waitTiles && m.areTilesLoaded()) this.waitTiles = false;');
    expect(src).toContain('if (this.waitTiles) { this.weight = 0;');
  });
});
