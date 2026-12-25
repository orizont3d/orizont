// The firefly look's layers: copies of the line (source, filter, color), the lamps as circles, the veil; valid MapLibre.
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { FIREFLY } from '../core/firefly';
import { LAMPS, VEIL, fireflyLines, fireflyPoints, fireflyVeil } from './firefly';

const line = { id: 'od:zboruri', type: 'line', source: 's', filter: ['==', ['get', 'kind'], 'airline'], paint: { 'line-color': ['match', ['get', 'kind'], 'airline', '#9ad7ff', '#e8c27a'] } } as never;

describe('the firefly look on the map', () => {
  it('copies a line into two halos in its own color and a white core, widest first', () => {
    const [outer, inner, core] = fireflyLines(line, FIREFLY);
    expect([outer.id, inner.id, core.id]).toEqual(['od:zboruri-firefly-outer', 'od:zboruri-firefly-inner', 'od:zboruri-firefly-core']);
    for (const l of [outer, inner, core]) { expect(l.source).toBe('s'); expect(l.filter).toEqual(['==', ['get', 'kind'], 'airline']); }
    expect(outer.paint?.['line-color']).toEqual(['match', ['get', 'kind'], 'airline', '#9ad7ff', '#e8c27a']);
    expect(core.paint?.['line-color']).toBe('#ffffff');
    expect(fireflyLines(line, { ...FIREFLY, color: '#ffcc66' })[0].paint?.['line-color']).toBe('#ffcc66');
  });
  it('draws the lamps in the accent, or the look\'s color, with the groups\' breathing', () => {
    const still = fireflyPoints(LAMPS, FIREFLY, '#ffd9a0');
    expect(still.map((l) => l.id)).toEqual([`${LAMPS}-outer`, `${LAMPS}-inner`, `${LAMPS}-core`]);
    expect(still[0].paint?.['circle-color']).toBe('#ffd9a0'); expect(still[2].paint?.['circle-color']).toBe('#ffffff');
    expect(typeof still[0].paint?.['circle-opacity']).toBe('number');
    const moving = fireflyPoints(LAMPS, FIREFLY, '#ffd9a0', [1, 0.8, 0.6, 0.8]);
    const breathing = moving[0].paint?.['circle-opacity'];
    expect(Array.isArray(breathing) && breathing[0]).toBe('match');
  });
  it('veils the basemap by the look, never wholly', () => {
    expect(fireflyVeil(FIREFLY).paint).toEqual({ 'background-color': '#05070c', 'background-opacity': 0.6 });
    expect(fireflyVeil({ veil: 3, veilColor: '#000000' }).paint?.['background-opacity']).toBe(0.95);
  });
  it('is valid MapLibre, still and breathing', () => {
    const layers = [fireflyVeil(FIREFLY), ...fireflyLines(line, FIREFLY), ...fireflyPoints(LAMPS, FIREFLY, '#ffd9a0'), ...fireflyPoints(LAMPS, FIREFLY, '#ffd9a0', [1, 0.8, 0.6, 0.8]).map((l) => ({ ...l, id: `${l.id}-b` }))];
    const style = { version: 8, sources: { s: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }, [LAMPS]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, generateId: true } }, layers };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
    expect(layers[0].id).toBe(VEIL);
  });
  it('keeps only the lines with the asked property (fx.firefly.only), still valid MapLibre', () => {
    const lines = fireflyLines(line, { ...FIREFLY, only: 'low' });
    expect(lines.every((l) => JSON.stringify(l.filter) === JSON.stringify(['all', ['==', ['get', 'kind'], 'airline'], ['to-boolean', ['get', 'low']]]))).toBe(true);
    const style = { version: 8, sources: { s: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } }, layers: lines };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
