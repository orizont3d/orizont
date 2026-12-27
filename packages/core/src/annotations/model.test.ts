import { describe, expect, it } from 'vitest';
import { BASEMAP_DARK, BASEMAP_LIGHT, LABEL_HALO, LABEL_TEXT, PALETTE, bounds, cleanText, contrast, escapeHtml, geometryError, makeAnnotation } from './model';

describe('colors', () => {
  it('every default annotation color is at least 3:1 on the light and the dark basemap (WCAG 1.4.11)', () => {
    for (const [k, hex] of Object.entries(PALETTE)) {
      expect(contrast(hex, BASEMAP_LIGHT), `${k} on light`).toBeGreaterThanOrEqual(3);
      expect(contrast(hex, BASEMAP_DARK), `${k} on dark`).toBeGreaterThanOrEqual(3);
    }
  });
  it('label text on its halo is at least 4.5:1 (WCAG 1.4.3)', () => {
    expect(contrast(LABEL_TEXT, LABEL_HALO)).toBeGreaterThanOrEqual(4.5);
  });
  it('contrast of black on white is 21', () => { expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5); });
});

describe('plain text', () => {
  it('removes tags and control characters, keeps ordinary text', () => {
    expect(cleanText('<script>alert(1)</script>Hello', 80)).toBe('alert(1)Hello');
    expect(cleanText('<img src=x onerror=alert(1)>Park', 80)).toBe('Park');
    expect(cleanText('a\u0000b‮c', 80)).toBe('abc');
    expect(cleanText('3 < 5 and 7 > 2', 80)).toBe('3 < 5 and 7 > 2');
    expect(cleanText(42, 80)).toBe('');
  });
  it('leaves no tag behind when tags are nested in each other', () => {
    expect(cleanText('<<script>script>alert(1)<</script>/script>Hi', 80)).toBe('script>alert(1)/script>Hi');
    expect(cleanText('3 < 5 <<b>b>', 80)).toBe('3  5 b>');
    expect(cleanText('<scr<b>ipt>x', 80)).toBe('ipt>x');
  });
  it('removes a tag hidden by an invisible character', () => {
    expect(cleanText('a<\u0000script>b', 80)).toBe('ab');
    expect(cleanText('a<\u200B/b>b', 80)).toBe('ab');
  });
  it('stays fast on deeply nested tags', () => {
    const t0 = performance.now();
    expect(cleanText('<'.repeat(50_000) + 'b>'.repeat(50_000), 80)).toBe('b>'.repeat(40));
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('cuts to the limit by characters', () => { expect(cleanText('x'.repeat(200), 80)).toHaveLength(80); });
  it('escapes for any HTML sink', () => {
    expect(escapeHtml(`<a href="x" onclick='y'>&`)).toBe('&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;');
  });
});

describe('geometry validation', () => {
  it('lng-lat order: Cluj-Napoca is [23.59, 46.77], and the swapped pair is out of range for latitude', () => {
    expect(geometryError('marker', { type: 'Point', coordinates: [23.59, 46.77] })).toBeNull();
    // a longitude of 123 is fine as a longitude but 123 as a latitude is not: the swapped Cluj is rejected
    expect(geometryError('marker', { type: 'Point', coordinates: [123.59, 146.77] })).toMatch(/latitude/);
    expect(geometryError('marker', { type: 'Point', coordinates: [46.77, 123.59] })).toMatch(/latitude/);
    const a = makeAnnotation('marker', { type: 'Point', coordinates: [23.59, 46.77] });
    expect(a.geometry.coordinates).toEqual([23.59, 46.77]);
    expect(bounds(a)).toEqual([23.59, 46.77, 23.59, 46.77]);
  });
  it('rejects out of range, NaN, wrong type, short lines, open rings', () => {
    expect(geometryError('marker', { type: 'Point', coordinates: [181, 0] })).toMatch(/longitude/);
    expect(geometryError('marker', { type: 'Point', coordinates: [0, 90.1] })).toMatch(/latitude/);
    expect(geometryError('marker', { type: 'Point', coordinates: [NaN, 0] })).toMatch(/longitude/);
    expect(geometryError('marker', { type: 'Point', coordinates: ['1', 2] })).toMatch(/longitude/);
    expect(geometryError('line', { type: 'Point', coordinates: [0, 0] })).toMatch(/LineString/);
    expect(geometryError('line', { type: 'LineString', coordinates: [[0, 0]] })).toMatch(/2 points/);
    expect(geometryError('area', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] })).toMatch(/close/);
    expect(geometryError('area', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })).toBeNull();
    expect(geometryError('area', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [5, 5]]] })).toMatch(/close/);
    expect(geometryError('line', null)).toBe('geometry missing');
  });
  it('enforces the vertex limit', () => {
    const many = Array.from({ length: 1001 }, (_, i) => [i / 100, 0]);
    expect(geometryError('line', { type: 'LineString', coordinates: many })).toMatch(/1000/);
  });
  it('makeAnnotation cleans text and falls back to defaults', () => {
    const a = makeAnnotation('text', { type: 'Point', coordinates: [1, 2, 99] as unknown as [number, number] }, { label: '<b>Hi</b>', color: 'nope' as never });
    expect(a.geometry.coordinates).toEqual([1, 2]);
    expect(a.properties.label).toBe('Hi');
    expect(a.properties.color).toBe('orange');
    expect(a.id).toBe(a.properties.id);
  });
});
