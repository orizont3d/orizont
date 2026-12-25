// The motion kit on the map: the field's expression is one MapLibre accepts for the property it drives (checked with
// the style specification, no browser), the layer's own value is kept and given back, its color is never touched.
import { describe, expect, it } from 'vitest';
import { expression, latest } from '@maplibre/maplibre-gl-style-spec';
import { applyMotionField, applyTrimToLayer, fieldPaint, fieldPaintProp } from './motion-kit';
import { fieldProgressExpr, trimGradient } from '../core/motion-kit/map-expr';
import { trimWindow } from '../core/motion-kit/trim';
import { fieldOnMapAt } from '../core/motion-kit/at';
import type { Story } from '../core/stories';

const spec = latest as unknown as Record<string, Record<string, never>>;
const valid = (expr: unknown, group: string, prop: string) => { const r = expression.createPropertyExpression(expr, 'paint', spec[group][prop]); return r.result === 'success' ? 'success' : JSON.stringify(r.value.map((e) => e.message)); };
const OWN = ['coalesce', ['get', 'h'], 9];

describe('the expressions are valid MapLibre', () => {
  it('a field by distance and by value on an extrusion height, on a fill opacity', () => {
    const byDistance = fieldProgressExpr({ by: 'distance', from: [23.5899, 46.7697], radius: 1800 }, 1.5, { spread: 4, seconds: 1.2 });
    const byValue = fieldProgressExpr({ by: 'value', prop: 'h', min: 3, max: 40 }, 1.5, { spread: 4, seconds: 1.2, ease: 'settle', settle: { overshoot: 0.12 } });
    expect(valid(fieldPaint(OWN, byDistance, 'height'), 'paint_fill-extrusion', 'fill-extrusion-height')).toBe('success');
    expect(valid(fieldPaint(OWN, byValue, 'height'), 'paint_fill-extrusion', 'fill-extrusion-height')).toBe('success');
    expect(valid(fieldPaint(0.6, byDistance, 'opacity'), 'paint_fill', 'fill-opacity')).toBe('success');
    expect(valid(fieldPaint(undefined, byValue, 'opacity'), 'paint_circle', 'circle-opacity')).toBe('success');
  });
  it('the trim gradient on a line', () => {
    for (const k of [0.01, 0.4, 0.99]) for (const mode of ['draw', 'run'] as const) expect(valid(trimGradient(trimWindow(k, { mode }), '#ffffff'), 'paint_line', 'line-gradient')).toBe('success');
  });
});

describe('which property a field drives', () => {
  it('height on extrusions, opacity where MapLibre has it per feature, nothing else', () => {
    expect(fieldPaintProp('fill-extrusion', 'height')).toBe('fill-extrusion-height');
    expect(fieldPaintProp('fill', 'height')).toBeNull();
    expect(fieldPaintProp('fill', 'opacity')).toBe('fill-opacity');
    expect(fieldPaintProp('line', 'opacity')).toBe('line-opacity');
    expect(fieldPaintProp('circle', 'opacity')).toBe('circle-opacity');
    expect(fieldPaintProp('fill-extrusion', 'opacity')).toBeNull();
    for (const type of ['fill', 'line', 'circle', 'fill-extrusion', 'symbol']) for (const p of ['height', 'opacity'] as const) expect(fieldPaintProp(type, p) ?? '').not.toMatch(/color/);
  });
  it('a value that follows the zoom is left alone', () => {
    expect(fieldPaint(['interpolate', ['linear'], ['zoom'], 10, 0, 14, 1], 0.5, 'opacity')).toBeNull();
    expect(fieldPaint(undefined, 0.5, 'height')).toBeNull();
  });
});

function fakeMap(layers: Record<string, { type: string; paint: Record<string, unknown> }>) {
  const sets: [string, string, unknown][] = [];
  return {
    sets,
    getStyle: () => ({}),
    getLayer: (id: string) => (layers[id] ? { id, type: layers[id].type } : undefined),
    getPaintProperty: (id: string, prop: string) => layers[id].paint[prop],
    setPaintProperty: (id: string, prop: string, v: unknown) => { layers[id].paint[prop] = v; sets.push([id, prop, v]); },
  };
}

describe('the field on a layer', () => {
  it('multiplies the own height, restores it exactly, never sets a color', () => {
    const layers = { 'od:cladiri-3d': { type: 'fill-extrusion', paint: { 'fill-extrusion-height': OWN, 'fill-extrusion-color': '#445566' } } };
    const m = fakeMap(layers);
    applyMotionField(m, { layer: 'cladiri-3d', property: 'height', progress: 0.25 });
    expect(layers['od:cladiri-3d'].paint['fill-extrusion-height']).toEqual(['*', ['max', 0.001, 0.25], OWN]);
    applyMotionField(m, { layer: 'cladiri-3d', property: 'height', progress: 0.75 });
    // the second frame multiplies the layer's OWN value, not the first frame's product
    expect(layers['od:cladiri-3d'].paint['fill-extrusion-height']).toEqual(['*', ['max', 0.001, 0.75], OWN]);
    applyMotionField(m, null);
    expect(layers['od:cladiri-3d'].paint['fill-extrusion-height']).toBe(OWN);
    expect(layers['od:cladiri-3d'].paint['fill-extrusion-color']).toBe('#445566');
    expect(m.sets.every(([, prop]) => !/color/.test(prop))).toBe(true);
  });
  it('a layer the map does not have, or a property it cannot follow: nothing is set', () => {
    const m = fakeMap({ 'od:cladiri-3d': { type: 'fill-extrusion', paint: {} } });
    applyMotionField(m, { layer: 'nothing', property: 'height', progress: 0.5 });
    applyMotionField(m, { layer: 'cladiri-3d', property: 'opacity', progress: 0.5 });
    expect(m.sets).toEqual([]);
  });
  it('the trim on a line layer of the map', () => {
    const layers = { route: { type: 'line', paint: {} as Record<string, unknown> } };
    const m = fakeMap(layers);
    applyTrimToLayer(m, 'route', trimWindow(0.5), '#fff');
    expect(layers.route.paint['line-gradient']).toEqual(['step', ['line-progress'], '#fff', 0.5, 'rgba(0, 0, 0, 0)']);
  });
});

describe('the field on the clip clock', () => {
  const story = { steps: [
    { cam: [0, 0, 1, 0, 0], duration: 4, text: { ro: '', en: '' } },
    { cam: [0, 0, 1, 0, 0], duration: 10, fly: 2, text: { ro: '', en: '' }, fx: { motion: { field: { enabled: true, layer: 'cladiri-3d', by: 'distance', from: [23.59, 46.77], radius: 1000, spread: 2, seconds: 1 } } } },
  ] } as unknown as Story;
  it('none on a step without it; at 0 until the camera lands; none once every feature is in place', () => {
    expect(fieldOnMapAt(story, 1)).toBeNull();
    expect(fieldOnMapAt(story, 4.5)).toEqual({ layer: 'cladiri-3d', property: 'height', progress: 0 });
    expect(fieldOnMapAt(story, 6)).toEqual({ layer: 'cladiri-3d', property: 'height', progress: 0 });
    expect((fieldOnMapAt(story, 7.5)!.progress as unknown[])[0]).toBe('interpolate');
    expect(fieldOnMapAt(story, 9.01)).toBeNull();
    expect(fieldOnMapAt(story, 7.5, true)).toBeNull();
  });
  it('the same time gives the same field', () => {
    expect(JSON.stringify(fieldOnMapAt(story, 7.3))).toBe(JSON.stringify(fieldOnMapAt(story, 7.3)));
  });
});
