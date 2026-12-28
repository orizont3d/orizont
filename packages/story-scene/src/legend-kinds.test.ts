// SPDX-License-Identifier: Apache-2.0
// The legend gate (legend-kinds.mjs): a legend entry drawn with another geometry than its layer fails, so does a mark
// the story draws itself with no declared kind; a key item that names nothing and declares nothing.
import { describe, expect, it } from 'vitest';
import { entrySymbol, fromLibraryStory, itemGeometry, layerGeometry, legendKindProblems, type GateStory } from './legend-kinds.mjs';

const place = {
  layers: {
    roads: [{ id: 'roads::casing', type: 'line' }, { id: 'roads::label', type: 'symbol', layout: { 'text-field': 'x' } }],
    shops: [{ id: 'shops', type: 'circle' }],
    parks: [{ id: 'parks', type: 'fill' }, { id: 'parks::edge', type: 'line' }],
  },
  legends: {
    roads: [{ label: { en: 'Road' }, color: '#111' }],
    shops: [{ label: { en: 'Shop' }, color: '#222', kind: 'point' }],
    parks: [{ label: { en: 'Park' }, color: '#333', layers: ['parks'] }],
  },
};
const story = (steps: GateStory['steps']): GateStory[] => [{ id: 's', place: 'p', steps }];

describe('legend kinds', () => {
  it('reads the geometry from the layer type', () => {
    expect(['line', 'circle', 'fill', 'fill-extrusion', 'raster'].map((type) => layerGeometry({ type }))).toEqual(['line', 'point', 'area', 'area', null]);
    expect(layerGeometry({ type: 'symbol', layout: { 'icon-image': 'x' } })).toBe('point');
    expect(entrySymbol({ shape: 'dashed' })).toBe('line');
    expect(entrySymbol({ kind: 'point' })).toBe('point');
    expect(entrySymbol({})).toBe('area');
    expect(itemGeometry({}, 'roads', place.layers.roads)).toEqual(['line']);
    // a module of two geometries: only an item naming its layer can be told
    expect(itemGeometry({}, 'parks', place.layers.parks)).toBeNull();
  });

  it('a line drawn as a square fails; the same with its kind passes', () => {
    const bad = legendKindProblems(story([{ modules: ['roads', 'shops', 'parks'] }]), { p: place });
    expect(bad.fail).toEqual(['p roads legend 0 "Road": drawn as area, its layer draws line']);
    const good = legendKindProblems(story([{ modules: ['roads'] }]), { p: { ...place, legends: { roads: [{ label: { en: 'Road' }, color: '#111', kind: 'line' }] } } });
    expect(good.fail).toEqual([]);
  });

  it("a step key's item: its named legend item decides; an effect's mark needs its shape; so does a bare one", () => {
    const steps = [{ modules: ['shops'], key: { items: [
      { color: '#222', of: 'legend:shops:0', label: { en: 'Shop' } },
      { color: '#00b4d8', of: 'firefly.lineColor', label: { en: 'Flight track' } },
      { color: '#00b4d8', of: 'firefly.lineColor', shape: 'line', label: { en: 'Flight track' } },
      { color: '#7b8fa3', of: 'heightHue:45', label: { en: '45 m' } },
      { color: '#b7791f', label: { en: 'The eye' } },
      { color: '#b7791f', of: 'legend:shops:4', label: { en: 'Gone' } },
    ] } }];
    const r = legendKindProblems(story(steps), { p: place });
    expect(r.fail).toEqual([
      's step 1 key 1 "Shop": drawn as area, the legend item it names (legend:shops:0) as point',
      's step 1 key 2 "Flight track": a mark the story draws itself (firefly.lineColor) with no declared kind (shape)',
      's step 1 key 5 "The eye": names no layer and declares no kind (shape), so it would be shown as a square',
      's step 1 key 6 "Gone": names legend:shops:4, which is not in the place\'s legends',
    ]);
  });

  it('an entry of a module with several geometries must name its layer or its kind', () => {
    const mixed = (item: object) => ({ p: { ...place, legends: { parks: [{ label: { en: 'Park' }, color: '#333', ...item }] } } });
    expect(legendKindProblems(story([{ modules: ['parks'] }]), mixed({})).fail).toHaveLength(1);
    expect(legendKindProblems(story([{ modules: ['parks'] }]), mixed({ kind: 'line' })).fail).toEqual([]);
    expect(legendKindProblems(story([{ modules: ['parks'] }]), mixed({ layers: ['parks'] })).fail).toEqual([]);
  });

  it('a mark a module draws itself must say its kind; an unknown place fails', () => {
    const own = { ...place, legends: { shops: [{ label: { en: 'Rings' }, color: '#222', custom: true }] } };
    expect(legendKindProblems(story([{ modules: ['shops'] }]), { p: own }).fail).toEqual(['p shops legend 0 "Rings": a mark the module draws itself with no declared kind']);
    expect(legendKindProblems(story([{}]), {}).fail).toEqual(['s: no layers for its place p']);
  });

  it("an area the story draws itself is kind fill; shape square is the access symbol", () => {
    const row = (x: object) => legendKindProblems(story([{ key: { items: [{ label: { en: 'A' }, color: '#111', ...x }] } }]), { p: place }).fail;
    expect(row({ kind: 'fill' })).toEqual([]);
    expect(row({ shape: 'square' })).toEqual([expect.stringContaining("an area is kind: 'fill'")]);
  });

  it("reads a library story's x- fields", () => {
    const s = fromLibraryStory({ id: 'x', 'x-place': 'p', steps: [{ 'x-key': { items: [] }, 'x-modules': ['roads'] }] });
    expect(s).toEqual({ id: 'x', place: 'p', steps: [{ key: { items: [] }, modules: ['roads'], fx: {} }] });
  });
});
