import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { openOpacity, openSlot } from './opening';

describe('open now', () => {
  it('finds the half hour of the week', () => {
    expect(openSlot('2026-11-23', 12, 0)).toBe(24); // a Monday, noon
    expect(openSlot('2026-11-29', 23, 45)).toBe(6 * 48 + 47); // the Sunday, the last half hour
    expect(openSlot('2026-11-24', 8, 30)).toBe(48 + 17);
  });
  it('is a valid style expression', () => {
    const style = { version: 8, sources: { p: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } }, layers: [{ id: 'g', type: 'circle', source: 'p', paint: { 'circle-opacity': openOpacity(24) } }] };
    expect(validateStyleMin(style as never)).toEqual([]);
  });
});
