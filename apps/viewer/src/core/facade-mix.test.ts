import { describe, expect, it } from 'vitest';
import { facadeMix, PLASTERS } from './facade-mix';
import { roofTreeGreen } from './roof-trees';
import { FACADE_REAL } from './facade-real';

const look = { glassFromH: 25.6, glassShare: 0.45, panelShare: 0.35 };
const seeds = Array.from({ length: 400 }, (_, i) => i / 400);

describe('facadeMix', () => {
  it('keeps OSM material', () => expect(facadeMix({ material: 'brick', kind: 'office' }, 60, 0.3, look).kind).toBe(1));
  it('homes are never glass under 40 m, plaster or panel with a palette colour', () => {
    for (const s of seeds) { const m = facadeMix({ kind: 'apartments' }, 30, s, look); expect([2, 7]).toContain(m.kind); expect(PLASTERS).toContain(m.color); }
  });
  it('15-40 m without a use is not glass', () => { for (const s of seeds) expect(facadeMix({}, 30, s, look).kind).not.toBe(3); });
  it('only a share of the offices is glass, deterministic', () => {
    const g = seeds.filter((s) => facadeMix({ kind: 'office' }, 30, s, look).kind === 3).length / seeds.length;
    expect(g).toBeGreaterThan(0.3); expect(g).toBeLessThan(0.6);
    expect(facadeMix({ kind: 'office' }, 30, 0.42, look)).toEqual(facadeMix({ kind: 'office' }, 30, 0.42, look));
  });
  it('small untagged buildings stay unchanged', () => expect(facadeMix({}, 9, 0.5, look)).toEqual({ kind: 0, color: null }));
  it('off by default (other days unchanged)', () => expect(FACADE_REAL.typeMix).toBe(false));
});

describe('roof trees green', () => {
  it('is a light fresh green towards #9ccf5a', () => {
    for (const t of [0, 0.5, 1]) { const [r, g, b] = roofTreeGreen(t); expect(g).toBeGreaterThan(0.6); expect(g).toBeGreaterThan(r); expect(r).toBeGreaterThan(b); }
    const [r, g, b] = roofTreeGreen(1); expect(Math.abs(r - 0xa8 / 255) + Math.abs(g - 0xe0 / 255) + Math.abs(b - 0x5a / 255)).toBeLessThan(0.05); // 21:20: greener
  });
});
