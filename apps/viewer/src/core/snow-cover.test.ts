import { describe, expect, it } from 'vitest';
import { snowCoverAmount, SNOW_COVER_GLSL } from './snow-cover';

const GLSL3 = ['flat', 'smooth', 'sample', 'patch', 'input', 'output', 'filter', 'active', 'common', 'shared', 'half', 'fixed', 'long', 'short', 'class', 'union', 'inline'];
const declared = (src: string) => Array.from(src.matchAll(/\b(?:float|int|bool|[biu]?vec[234]|mat[234])\s+([A-Za-z_]\w*)\s*[=;,)]/g), (m) => m[1]);

describe('snow cover', () => {
  it('only up-facing faces take snow, by depth; no depth, no snow', () => {
    expect([snowCoverAmount(1, 5), snowCoverAmount(1, 2.5), snowCoverAmount(0.2, 20), snowCoverAmount(1, 0), snowCoverAmount(1, null), snowCoverAmount(1, NaN)]).toEqual([1, 0.5, 0, 0, 0, 0]);
    expect(snowCoverAmount(0.6, 5)).toBeLessThan(1);
  });
  it('its GLSL keeps the same constants and uses no GLSL ES 3 keyword as a name', () => {
    expect(SNOW_COVER_GLSL).toContain('(nrm.y - 0.35) / 0.55');
    expect(SNOW_COVER_GLSL).toContain('depthCm / 5.0');
    expect(declared(SNOW_COVER_GLSL).filter((v) => GLSL3.includes(v))).toEqual([]);
  });
});
