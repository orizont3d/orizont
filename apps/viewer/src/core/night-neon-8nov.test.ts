// The neon-night grade, the city-lit fog and the wet asphalt; all off by default.
import { describe, expect, it } from 'vitest';
import { GRADE, LUTS } from './grade';
import { filmGradeOf } from './film-grade';
import { NEON_NIGHT, neonNightTables, toneFilterId, toneFilterMarkup, toneOn } from './tone';
import { HEIGHT_FOG, fogGlow, fogSlices } from './height-fog';
import { WET_STREETS, WET_TAPS, grazing, wetStrength, wetTapWeight, wetUniforms } from './wet-streets';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';
import { ROAD_FRAG } from '../three/city-shaders';

const NEON = { ...GRADE, lut: 'neon-night' as const };
const lerp = (t: number[], x: number) => { const n = t.length - 1, i = Math.min(n - 1, Math.floor(x * n)), f = x * n - i; return t[i] + (t[i + 1] - t[i]) * f; };
const graded = (c: [number, number, number]) => { const t = neonNightTables(); return [lerp(t.r, c[0]), lerp(t.g, c[1]), lerp(t.b, c[2])]; };

describe('the neon-night look (one recipe in the same grade system as AgX)', () => {
  it('is off by default and a recipe of fx.grade.lut', () => {
    expect(fxDefaults().grade.lut).toBe('');
    expect(LUTS['neon-night']).toMatch(/saturate/);
    const fam = FX_FAMILIES.find((f) => f.id === 'grade')!;
    expect(JSON.stringify(fam)).toContain('neon-night');
  });
  it('keeps black and white and every table monotonic', () => {
    const t = neonNightTables();
    for (const ch of [t.r, t.g, t.b]) {
      expect(ch[0]).toBeCloseTo(0, 6); expect(ch[ch.length - 1]).toBeCloseTo(1, 6);
      for (let i = 1; i < ch.length; i++) expect(ch[i]).toBeGreaterThanOrEqual(ch[i - 1]);
    }
  });
  it('leans the shadows violet and the lights magenta', () => {
    const [r, g, b] = graded([0.2, 0.2, 0.2]);
    expect(b).toBeGreaterThan(r); expect(b).toBeGreaterThan(g);
    const [r2, g2] = graded([0.7, 0.7, 0.7]);
    expect(r2).toBeGreaterThan(g2);
  });
  it('keeps the lush green readable: a park green and a lamp-lit leaf stay green', () => {
    for (const c of [[0.16, 0.42, 0.18], [0.35, 0.62, 0.22], [0.08, 0.2, 0.1]] as [number, number, number][]) {
      const [r, g, b] = graded(c);
      expect(g).toBeGreaterThan(r); expect(g).toBeGreaterThan(b);
      expect(g).toBeGreaterThan(c[1] * 0.96);   // green loses at most ~3 %
    }
    expect(Math.abs(NEON_NIGHT.g[0])).toBeLessThan(Math.abs(NEON_NIGHT.b[0]));
  });
  it('rides in the tone filter: one SVG filter, its own id, the curve then the split tone', () => {
    expect(toneOn(NEON)).toBe(true);
    expect(toneOn({ ...GRADE })).toBe(false);
    expect(toneFilterId(NEON)).toMatch(/-neon$/);
    expect(toneFilterId({ ...GRADE, tone: 'agx' })).not.toMatch(/neon/);
    const m = toneFilterMarkup({ ...NEON, tone: 'agx' });
    expect(m.match(/<filter /g)).toHaveLength(1);
    expect(m.indexOf('feFuncB type="table"')).toBeGreaterThan(-1);
    expect(m.lastIndexOf('<feComponentTransfer>')).toBeGreaterThan(m.indexOf('<feComponentTransfer>'));
  });
  it('has a twin preset in the export film grade (the WebGL path)', () => {
    const p = filmGradeOf(NEON);
    expect(p.shadow[2]).toBeGreaterThan(p.shadow[0]);
    expect(p.highlight[0]).toBeGreaterThan(p.highlight[1]);
  });
});

describe('the height fog lit by the city', () => {
  it('glows nowhere by default (the slices as they were)', () => {
    expect(HEIGHT_FOG.glowGain).toBe(0);
    expect(fogGlow(HEIGHT_FOG, 0)).toBe(0);
    expect(fogGlow({ ...HEIGHT_FOG, glow: '#ff4fd8' }, 0)).toBe(0);
  });
  it('glows most at the floor and thins with height', () => {
    const f = { ...HEIGHT_FOG, thickness: 70, glow: '#ff4fd8', glowGain: 0.35, glowFalloff: 3 };
    expect(fogGlow(f, 0)).toBeCloseTo(0.35, 6);
    expect(fogGlow(f, 35)).toBeLessThan(fogGlow(f, 5));
    expect(fogGlow(f, 70)).toBeCloseTo(0.35 * Math.exp(-3), 6);
  });
  it('keeps the same slices (no new objects)', () => {
    expect(fogSlices({ ...HEIGHT_FOG, glow: '#ff4fd8', glowGain: 0.5 } as never)).toEqual(fogSlices(HEIGHT_FOG));
  });
  it('is in the panel', () => { expect(JSON.stringify(FX_FAMILIES.find((f) => f.id === 'fogHeight'))).toContain('fx.fogHeight.glow'); });
});

describe('the wet streets (illustrative)', () => {
  it('are off by default and draw nothing by day', () => {
    expect(fxDefaults().wetStreets.enabled).toBe(false);
    expect(wetUniforms(WET_STREETS, 1).wet).toBe(0);
    expect(wetUniforms({ ...WET_STREETS, enabled: true }, 0).wet).toBe(0);
    expect(wetUniforms({ ...WET_STREETS, enabled: true }, 1).wet).toBeCloseTo(WET_STREETS.gain, 6);
    expect(wetUniforms({ ...WET_STREETS, enabled: true, sheen: '#6b3cff' }, 0.5).sheen).toBeCloseTo(0.5 * WET_STREETS.sheenGain, 6);
  });
  it('stretch more at a low camera', () => {
    expect(grazing(1, 1)).toBe(0);
    expect(grazing(8, 1)).toBeCloseTo(0.875, 6);
    expect(wetStrength(grazing(8, 1), 1)).toBeGreaterThan(wetStrength(grazing(1.2, 1), 1));
    expect(wetStrength(0, 1)).toBeCloseTo(0.25, 6);
  });
  it('fade along the streak; the shader carries the same taps and weights', () => {
    for (let i = 1; i < WET_TAPS; i++) expect(wetTapWeight(i)).toBeLessThan(wetTapWeight(i - 1));
    expect(ROAD_FRAG).toContain(`i < ${WET_TAPS}`);
    expect(ROAD_FRAG).toContain('exp(-float(i) * 0.45) * 0.55');
    expect(ROAD_FRAG).toContain('uWet * (0.25 + 0.75 * g * g)');
  });
  it('keep the ribbon as it was when off: the same car function feeds the ribbon and the streaks', () => {
    expect(ROAD_FRAG).toContain('vec4 col = carAt(vUv.x, sa);');
    expect(ROAD_FRAG).toContain('if (uWet > 0.0)');
    // the derivatives before any early exit
    expect(ROAD_FRAG.indexOf('dFdy(vUv.x)')).toBeLessThan(ROAD_FRAG.indexOf('discard'));
    expect(ROAD_FRAG.indexOf('dFdy(vUv.x)')).toBeLessThan(ROAD_FRAG.indexOf('if (uWet'));
  });
});
