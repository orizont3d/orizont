import { describe, expect, it } from 'vitest';
import { fromGeoJSON, toGeoJSON, toJSONString } from './geojson';
import { makeAnnotation } from './model';

const pt = (id: string) => makeAnnotation('marker', { type: 'Point', coordinates: [23.59, 46.77] }, { note: 'n' }, id);
const fc = (...features: unknown[]) => ({ type: 'FeatureCollection', features });
const feat = (geometry: unknown, properties: unknown = {}) => ({ type: 'Feature', geometry, properties });

describe('export', () => {
  it('writes a FeatureCollection in [lng, lat] order with simplestyle keys', () => {
    const area = makeAnnotation('area', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }, { color: 'blue' }, 'b1');
    const g = toGeoJSON([pt('a1'), area]);
    expect(g.type).toBe('FeatureCollection');
    expect(g.features[0].geometry).toEqual({ type: 'Point', coordinates: [23.59, 46.77] });
    expect(g.features[0].properties['marker-color']).toBe('#d9480f');
    expect(g.features[1].properties.fill).toBe('#1c7ed6');
  });
  it('round-trips through import unchanged', () => {
    const list = [pt('a1'), makeAnnotation('line', { type: 'LineString', coordinates: [[0, 0], [1, 1]] }, { color: 'teal', width: 'thick', label: 'L' }, 'l1')];
    const r = fromGeoJSON(toJSONString(list));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.features).toEqual(list);
  });
});

describe('import validation', () => {
  it('accepts a plain GeoJSON feature without our properties and infers the kind', () => {
    const r = fromGeoJSON(feat({ type: 'Point', coordinates: [23.59, 46.77] }, { title: 'Hall' }));
    expect(r.ok && r.features[0].properties.kind).toBe('text');
    const r2 = fromGeoJSON(fc(feat({ type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })));
    expect(r2.ok && r2.features[0].properties.kind).toBe('area');
  });
  it('rejects bad JSON, other shapes, other geometry types, empty collections', () => {
    expect(fromGeoJSON('{nope')).toEqual({ ok: false, errors: ['not valid JSON'] });
    expect(fromGeoJSON({ type: 'Topology' }).ok).toBe(false);
    expect(fromGeoJSON(fc()).ok).toBe(false);
    const r = fromGeoJSON(fc(feat({ type: 'MultiPoint', coordinates: [[0, 0]] })));
    expect(r.ok === false && r.errors[0]).toMatch(/unsupported geometry MultiPoint/);
  });
  it('rejects the whole file when one feature has coordinates out of range, naming the feature', () => {
    const r = fromGeoJSON(fc(feat({ type: 'Point', coordinates: [10, 10] }), feat({ type: 'Point', coordinates: [10, 200] })));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['feature 2: latitude out of range: 200']);
  });
  it('catches swapped lat / lng when the latitude would exceed 90', () => {
    const r = fromGeoJSON(feat({ type: 'Point', coordinates: [46.77, 123.59] }));
    expect(r.ok).toBe(false);
  });
  it('strips script-capable text', () => {
    const r = fromGeoJSON(feat({ type: 'Point', coordinates: [1, 1] }, { label: '<script>x</script>Spot', note: '<img onerror=x>ok' }));
    expect(r.ok && r.features[0].properties.label).toBe('xSpot');
    expect(r.ok && r.features[0].properties.note).toBe('ok');
  });
  it('rejects text over the limits and files over the size or count limits', () => {
    expect(fromGeoJSON(feat({ type: 'Point', coordinates: [1, 1] }, { note: 'x'.repeat(501) })).ok).toBe(false);
    expect(fromGeoJSON('x'.repeat(2_000_001)).ok).toBe(false);
    const many = Array.from({ length: 501 }, () => feat({ type: 'Point', coordinates: [1, 1] }));
    expect(fromGeoJSON(fc(...many)).ok).toBe(false);
    const big = Array.from({ length: 20 }, () => feat({ type: 'LineString', coordinates: Array.from({ length: 1000 }, (_, i) => [i / 10, 1]) }));
    const r = fromGeoJSON(fc(...big));
    expect(r.ok).toBe(true);
    const bigger = Array.from({ length: 21 }, () => feat({ type: 'LineString', coordinates: Array.from({ length: 1000 }, (_, i) => [i / 10, 1]) }));
    expect(fromGeoJSON(fc(...bigger)).ok).toBe(false);
  });
  it('gives new ids when an id is missing, invalid, or already used', () => {
    const r = fromGeoJSON(fc(feat({ type: 'Point', coordinates: [1, 1] }, { id: 'a1' }), feat({ type: 'Point', coordinates: [1, 1] }, { id: '<bad>' })), [pt('a1')]);
    expect(r.ok).toBe(true);
    if (r.ok) { const ids = r.features.map((f) => f.id); expect(ids).not.toContain('a1'); expect(new Set(ids).size).toBe(2); expect(ids[1]).not.toBe('<bad>'); }
  });
});
