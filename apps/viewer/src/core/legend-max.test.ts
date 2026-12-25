import { describe, expect, it } from 'vitest';
import { hexHeightM } from './kit-layers';
import { maxAndFractions, niceRound, stepLegendItems } from './step-legend';
import { petitionRadius } from './petition-radius';

// The legend's largest value is the data's real maximum, its size
// is the size seen on the map, and the other values are round fractions of it.
describe('legends tied to the map\'s real maximum', () => {
  it('round fractions of the real maximum, never above it, each below the one before', () => {
    expect(niceRound(97.5)).toBe(100);
    expect(niceRound(48.75)).toBe(50);
    expect(maxAndFractions(195)).toEqual([195, 100, 50]);
    expect(maxAndFractions(12316, [1, 0.5, 0.1, 0.01])).toEqual([12316, 5000, 1000, 100]);
  });
  it('the height legend\'s largest prism is the measured height of the real maximum hexagon, within 2 px; the others are in proportion to their height', () => {
    const measured = 200;   // px of the map's largest hexagon as projected now (the frame's own measure)
    const rows = stepLegendItems({ extra: [{ label: { en: 'Height', ro: 'Înălțime' }, kind: 'height', height: { values: [], maxFrom: 'species.a_max_species', unit: { en: 'species', ro: 'specii' } } }] },
      () => [], 'en', undefined, { stat: (k) => (k === 'species.a_max_species' ? 195 : undefined), prismPx: (v) => (v === 195 ? measured : null) });
    const p = rows[0].prisms!;
    expect(p[0].value).toBe(195);
    expect(Math.abs(p[0].h - measured)).toBeLessThan(2);
    expect(rows[0].scale).toBe(1);
    expect(p[1].h).toBeCloseTo((hexHeightM(p[1].value) / hexHeightM(195)) * measured);
    expect(rows[0].max).toEqual({ value: 195, text: '195 species' });
  });
  it('the size legend\'s largest circle is the map\'s circle for the real maximum, at the frame\'s scale', () => {
    const rows = stepLegendItems({ extra: [{ label: { en: 'Size', ro: 'Marime' }, kind: 'area', area: { scale: 'petitions', values: [], maxFrom: 'petitions.max_signatures', fractions: [1, 0.5, 0.1, 0.01], unit: { en: 'signatures', ro: 'semnături' } } }] },
      () => [], 'en', undefined, { stat: (k) => (k === 'petitions.max_signatures' ? 12316 : undefined), mapScale: 1.5 });
    expect(rows[0].circles![0].value).toBe(12316);
    expect(Math.abs(rows[0].circles![0].r * rows[0].scale! - petitionRadius(12316) * 1.5)).toBeLessThan(2);
    expect(rows[0].max!.text).toContain('12,316');
  });
  it('without a map to measure, the prisms fall back to the formula at the camera', () => {
    const rows = stepLegendItems({ extra: [{ label: { en: 'Height', ro: 'Înălțime' }, kind: 'height', height: { values: [100, 50], unit: { en: 'species', ro: 'specii' } } }] }, () => [], 'en', { zoom: 12.3, lat: 46.765, pitch: 56 });
    expect(rows[0].prisms!.length).toBe(2);
    expect(rows[0].scale).toBeUndefined();
  });
});

import { roundBelow, sizeLegendLayout } from './step-legend';
describe('two circles at least, a row apart', () => {
  it('the second value is the largest round one whose top is a row below the maximum\'s', () => {
    expect(roundBelow(12316).slice(0, 5)).toEqual([10000, 5000, 2000, 1000, 500]);
    const rows = stepLegendItems({ extra: [{ label: { en: 'Size', ro: 'Marime' }, kind: 'area', area: { scale: 'petitions', values: [], maxFrom: 'petitions.max_signatures', unit: { en: 'signatures', ro: 'semnături' } } }] },
      () => [], 'en', undefined, { stat: (k) => (k === 'petitions.max_signatures' ? 12316 : undefined) });
    const lay = sizeLegendLayout(rows[0].circles!, 1, 22.7);
    expect(lay.kept.length).toBeGreaterThanOrEqual(2);
    expect(lay.kept[0].value).toBe(12316);
    expect(Math.abs(lay.kept[1].top - lay.kept[0].top)).toBeGreaterThanOrEqual(22.7);
    expect(lay.kept[1].value).toBe(1000);   // B3: with the area-true radius (no 3 px offset) the round value a row below is 1,000
  });
});

describe('a bogus projection never spoils the legend', () => {
  const spec = { extra: [{ label: { en: 'Height', ro: 'Înălțime' }, kind: 'height', height: { values: [], maxFrom: 'species.a_max_species', unit: { en: 'species', ro: 'specii' } } }] };
  const cam = { zoom: 12.3, lat: 46.765, pitch: 56 };
  const stat = (k: string) => (k === 'species.a_max_species' ? 195 : undefined);
  it('NaN, zero, negative or absurd measured heights fall back to the formula', () => {
    for (const bad of [NaN, 0, -5, 1e6, Infinity]) {
      const r = stepLegendItems(spec as never, () => [], 'en', cam, { stat, prismPx: () => bad });
      expect(r[0].scale, String(bad)).toBeUndefined();
      expect(Number.isFinite(r[0].prisms![0].h) && r[0].prisms![0].h > 0, String(bad)).toBe(true);
    }
  });
});
