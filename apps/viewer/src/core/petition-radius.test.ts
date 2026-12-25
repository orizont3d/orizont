import { describe, expect, it } from 'vitest';
import { PETITION_STOPS, petitionRadius, petitionRadiusExpr } from './petition-radius';
import { sizeLegendLayout, stepLegendItems } from './step-legend';
import cetateni from '../../../../modules/cetateni/index';

// The legend's circle for a value IS the map's circle for that value: one table, the module's layer reads it, the legend reads it.
describe('the petitions\' circles', () => {
  const theme = { mode: 'light', palette: { bg: '#fff', ink: '#000' }, ui: {} } as never;
  it('the layer\'s radius expression is the table', () => {
    const paint = (cetateni.layers(theme)[0] as { paint: Record<string, unknown> }).paint;
    expect(paint['circle-radius']).toEqual(petitionRadiusExpr());
    expect(petitionRadiusExpr()).toEqual(['max', PETITION_STOPS[0][1], ['*', PETITION_STOPS[1][1] / PETITION_STOPS[1][0], ['sqrt', ['coalesce', ['get', 'signatures'], 0]]]]);
  });
  // AREA proportional, the 3 px only a floor (a threshold, never added)
  it('is proportional in AREA: radius = k * sqrt(signatures), a 3 px floor, never an offset', () => {
    expect(petitionRadius(0)).toBe(3);
    expect(petitionRadius(135 ** 2)).toBeCloseTo(22);
    const a = petitionRadius(10000), b = petitionRadius(2500);
    expect((a / b) ** 2).toBeCloseTo(4, 6);   // four times the signatures, four times the area
  });
  it('the legend row carries the map\'s radius for each candidate value, largest first, the unit once', () => {
    const rows = stepLegendItems({ extra: [{ label: { en: 'Circle size', ro: 'Marime' }, kind: 'area', area: { scale: 'petitions', values: [100, 1000, 5000, 12000], unit: { en: 'signatures', ro: 'semnături' } } }] }, () => [], 'en');
    const c = rows[0].circles!;
    expect(c.map((q) => q.r)).toEqual([12000, 5000, 1000, 100].map(petitionRadius));
    expect(rows[0].unit).toBe('signatures');
    // the circles' tops stay a row apart: two that would touch leave the larger one
    const lay = sizeLegendLayout(c, 1, 22);
    expect(lay.kept.map((k) => k.value)).toEqual([12000, 1000]);
    expect(lay.kept[0].unit).toBe(true);
    expect(lay.kept[1].unit).toBe(false);
    for (let i = 1; i < lay.kept.length; i++) expect(Math.abs(lay.kept[i].top - lay.kept[i - 1].top)).toBeGreaterThanOrEqual(22);
    // the circle drawn for a value is the map's circle for that value (S = 1 at 1080p)
    expect(lay.kept[0].r).toBeCloseTo(petitionRadius(12000));
  });
});
