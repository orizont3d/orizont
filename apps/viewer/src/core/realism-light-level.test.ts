// The baked sky and the cascades by quality level (core/realism-light.ts realismLightAtLevel,
// core/sun-cascades.ts cascadePlan), without a change to REALISM_LIGHT.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSM, REALISM_LIGHT, realismLightAtLevel, realismLightLook } from './realism-light';
import { cascadePlan, cascadeRadii, plannedRadii } from './sun-cascades';
import { resolveTheme } from './config';

const csm = { ...REALISM_LIGHT, enabled: true, env: true, shadows: 'csm' as const };

describe('the cascades by quality level', () => {
  it('level 0 = his two of 2048 px; 1 = one of 1024; 2 and 3 = the height field', () => {
    expect(cascadePlan(0)).toEqual({ cascades: 2, size: 2048 });
    expect(cascadePlan(0)).toEqual({ cascades: CSM.cascades, size: CSM.size });
    expect(cascadePlan(1)).toEqual({ cascades: 1, size: 1024 });
    expect(cascadePlan(2)).toBeNull();
    expect(cascadePlan(3)).toBeNull();
    expect(realismLightAtLevel(csm, 0).shadows).toBe('csm');
    expect(realismLightAtLevel(csm, 1).shadows).toBe('csm');
    expect(realismLightAtLevel(csm, 2).shadows).toBe('field');
    expect(realismLightAtLevel(csm, 3).shadows).toBe('field');
  });
  it('keeps the baked sky at every level (baked only when the Sun or the cover moves)', () => {
    for (const level of [0, 1, 2, 3]) expect(realismLightAtLevel(csm, level).env).toBe(true);
  });
  it('an export draws at level 0 (map/quality.ts), so it gets the two cascades', () => {
    const q = readFileSync(new URL('../map/quality.ts', import.meta.url), 'utf8');
    expect(q).toMatch(/exporting\.has\(m\) \? 0 :/);
    expect(cascadePlan(0)?.cascades).toBe(2);
  });
  it('one cascade covers the frame\'s middle and more: the near radius doubled, never past the far one', () => {
    const r = cascadeRadii(800, 4);
    expect(plannedRadii(r, { cascades: 2, size: 2048 })).toEqual([r[0], r[1]]);
    expect(plannedRadii(r, { cascades: 1, size: 1024 })).toEqual([2 * r[0]]);
    expect(plannedRadii([100, 150], { cascades: 1, size: 1024 })).toEqual([150]);
  });
  it('a look without the cascades or the baked sky (every published theme) comes back identical at every level', () => {
    const published = realismLightLook(resolveTheme('realism-today'));
    expect(published).toMatchObject({ env: false, shadows: 'field' });
    for (const level of [0, 1, 2, 3]) {
      expect(realismLightAtLevel(published, level)).toBe(published);
      expect(realismLightAtLevel(REALISM_LIGHT, level)).toBe(REALISM_LIGHT);
    }
  });
  it('REALISM_LIGHT itself is unchanged (the defaults of the published themes)', () => {
    expect(REALISM_LIGHT).toEqual({ enabled: false, anchors: [-12, -2, 6, 20], exposure: 0.44, env: false, shadows: 'field', haze: true });
    expect(CSM).toEqual({ cascades: 2, size: 2048, normalBias: 0.05 });
  });
  it('the layer reads the level each frame and sizes its maps by the plan', () => {
    const src = readFileSync(new URL('../three/realism-light-layer.ts', import.meta.url), 'utf8');
    expect(src).toContain('realismLightAtLevel(this.look, level)');
    expect(src).toContain('cascadePlan(level)');
    expect(src).toContain('new THREE.WebGLRenderTarget(plan.size, plan.size');
  });
});
