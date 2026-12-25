// The interface the story templates use ("Primul tur" adds "Your data" as a step later): userLayersFor(place),
// yourDataStep(place, layers), withYourData(base, place, layers, fallback). Pure: the registry, no map, no network.
import { afterEach, describe, expect, it } from 'vitest';
import { makeSource } from '@orizont3d/core/userdata/source';
import type { ParsedLayer } from '@orizont3d/core/userdata/types';
import { addLayer, clearLayers, patchLayer } from './registry';
import { frame, userLayersFor, withYourData, yourDataStep } from './your-data-step';

afterEach(() => clearLayers());
const CLUJ = { id: 'cluj-napoca', bbox: [23.45, 46.7, 23.75, 46.85] as [number, number, number, number], name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' } };
const layer = (name: string, pts: [number, number][]): ParsedLayer => ({
  name, format: 'geojson', crs: { epsg: 4326, how: 'format' }, geometry: 'point', fields: [],
  features: pts.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: {} })) as ParsedLayer['features'],
  bbox: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))],
  stats: { read: pts.length, kept: pts.length, dropped: 0, repaired: 0 }, issues: [],
});
const add = (l: ParsedLayer) => addLayer(l, makeSource({ name: l.name, licence: 'Unknown', origin: { kind: 'file', ref: `${l.name}.geojson` }, format: 'geojson', crs: l.crs, features: l.stats.kept, contentHash: '' }));

describe('userLayersFor(place)', () => {
  it('lists the visible layers that touch the place, in the order opened; a hidden or far layer is not in it', () => {
    add(layer('parks', [[23.59, 46.77], [23.6, 46.78]]));
    const far = add(layer('paris', [[2.35, 48.85]]));
    const hidden = add(layer('wells', [[23.58, 46.76]]));
    patchLayer(hidden.id, { visible: false });
    expect(userLayersFor(CLUJ).map((l) => [l.name, l.features, l.kept])).toEqual([['parks', 2, false]]);
    expect(userLayersFor({ id: 'paris', bbox: [2.2, 48.8, 2.5, 48.9] }).map((l) => l.id)).toEqual([far.id]);
  });
});

describe('yourDataStep / withYourData', () => {
  it('no layer, no step (a template skips it)', () => {
    expect(yourDataStep(CLUJ, [])).toBeNull();
    expect(withYourData(null, CLUJ, [], { theme: 'macheta', modules: [] })).toBeNull();
  });
  it('frames the layers, names each file with its count in both languages, keeps the story modules', () => {
    add(layer('parks', [[23.59, 46.77], [23.6, 46.78]]));
    add(layer('bench', [[23.595, 46.775]]));
    const s = yourDataStep(CLUJ, userLayersFor(CLUJ))!;
    expect(s.cam[0]).toBeCloseTo(23.595, 9); expect(s.cam[1]).toBeCloseTo(46.775, 9);
    expect(s.cam[2]).toBeGreaterThan(12); expect(s.cam[2]).toBeLessThanOrEqual(16);
    expect(s.modules).toBeUndefined(); expect(s.theme).toBeUndefined();
    expect(s.text.en).toBe('Your data on this map: parks, 2 features; bench, 1 feature. They are yours, not checked by us, and they stay in this browser.');
    expect(s.text.ro).toBe('Datele tale pe această hartă: parks, 2 obiecte; bench, 1 obiect. Sunt ale tale, neverificate de noi, și rămân în acest browser.');
  });
  it('appends the step to the place story under a mine- id (putStory takes it, no published story is replaced)', () => {
    add(layer('parks', [[23.59, 46.77]]));
    const base = { id: 'tour-cluj-napoca', day: 0, challenge: 'Tour', place: 'cluj-napoca', title: { en: 'T', ro: 'T' }, objective: { en: 'O', ro: 'O' }, theme: 'macheta', modules: [], steps: [{ cam: [1, 2, 3, 0, 0] as [number, number, number, number, number], duration: 6, text: { en: 'a', ro: 'a' } }] };
    const s = withYourData(base, CLUJ, userLayersFor(CLUJ), { theme: 'x', modules: [] })!;
    expect(s.id).toBe('mine-yourdata-cluj-napoca'); expect(s.steps).toHaveLength(2); expect(base.steps).toHaveLength(1);
    const alone = withYourData(undefined, CLUJ, userLayersFor(CLUJ), { theme: 'macheta', modules: ['cladiri-3d'] })!;
    expect(alone.title).toEqual({ en: 'Your data in Cluj-Napoca', ro: 'Datele tale în Cluj-Napoca' });
    expect([alone.theme, alone.modules, alone.steps.length]).toEqual(['macheta', ['cladiri-3d'], 1]);
  });
  it('a single point frames at street zoom, a country at a low zoom', () => {
    expect(frame([23.59, 46.77, 23.59, 46.77])[2]).toBe(15);
    expect(frame([20, 43.6, 29.7, 48.3])[2]).toBeLessThan(6);
  });
});
