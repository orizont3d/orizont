// The golden sky climbs, the Sun's core in the rays' mask, a warm halo, and
// the shadows drawn even without the buildings module (the trees cast alone).
import { describe, expect, it, vi } from 'vitest';
import { goldenWeight } from '../map/atmosphere';
import { coreMask, GOD_RAYS } from './god-rays';
import { daySky } from './twilight-sky';
import { parseHex } from './color';
import { setSunShadows } from '../map/sun-shadows';

describe('the golden-hour ending (W2c)', () => {
  it('the warm horizon climbs and the blue atmosphere steps back only with the full sky and a low Sun', () => {
    expect(goldenWeight('full', 3.8)).toBe(1);
    expect(goldenWeight('full', 2)).toBe(1);
    expect(goldenWeight('full', 8)).toBeGreaterThan(0); expect(goldenWeight('full', 8)).toBeLessThan(1);
    expect(goldenWeight('full', 20)).toBe(0);
    expect(goldenWeight(true, 3.8)).toBe(0); expect(goldenWeight(false, 3.8)).toBe(0);
    expect(goldenWeight('full', -5)).toBe(0);
  });
  it('at 2-4 degrees the horizon is orange, the zenith a dusty blue, the haze warm', () => {
    for (const a of [2, 3.8]) {
      const s = daySky(a), [hr, hg, hb] = parseHex(s.horizon)!, [fr, , fb] = parseHex(s.fog)!;
      expect(hr).toBeGreaterThan(230); expect(hb).toBeLessThan(110); expect(hr - hb).toBeGreaterThan(140); expect(hg).toBeGreaterThan(hb);
      expect(fr).toBeGreaterThan(fb + 80);
    }
  });
  it('the Sun core: full at the Sun on a bright frame, blocked by a dark trunk, none far off; off by default', () => {
    expect(GOD_RAYS.core).toBe(0); expect(GOD_RAYS.halo).toBe(0);
    expect(coreMask(0, 0.8, 0.03)).toBeCloseTo(1, 6);
    expect(coreMask(0, 0.1, 0.03)).toBe(0);
    expect(coreMask(0.2, 0.8, 0.03)).toBe(0);
    expect(coreMask(0.05, 0.8, 0.03)).toBeGreaterThan(0);
    expect(coreMask(0, 0.8, 0)).toBe(0);
  });
  it('the shadows are drawn without the 3D buildings module (under the first label)', () => {
    const layers = new Map<string, { type: string }>([['road', { type: 'line' }], ['label', { type: 'symbol' }]]);
    const added: { id: string; before?: string }[] = [];
    const m = {
      getLayer: (id: string) => layers.get(id), getLayersOrder: () => [...layers.keys()], getSource: vi.fn(() => undefined), addSource: vi.fn(),
      addLayer: (l: { id: string }, before?: string) => { added.push({ id: l.id, before }); layers.set(l.id, { type: 'raster' }); },
      setPaintProperty: vi.fn(), removeLayer: vi.fn(), removeSource: vi.fn(), getCenter: () => ({ lng: 23.58, lat: 46.77 }), on: vi.fn(), once: vi.fn(),
    };
    const g = globalThis as { document?: unknown };
    const had = g.document;
    g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
    try { setSunShadows(m as never, { id: 'cluj-napoca', center: [23.59, 46.77], timezone: 'Europe/Bucharest' } as never, { fx: { sunShadows: { enabled: true, trees: true } } }, () => '2026-11-09T16:30'); }
    finally { g.document = had; }
    expect(added).toEqual([{ id: 'fx:sun-shadows', before: 'label' }]);
  });
});
