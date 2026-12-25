// 17:50: the species named on the map, one label per modeled species on its tallest tree, from the data.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HEX_TREES, type HexTreeFeature } from './hex-trees';
import { placeTreeLabels, treeLabelAnchors, treeLabelText, type Box } from './tree-labels';

const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const f = (id: string, species: number | null, tree: string | null, at: [number, number] = [23.6, 46.77]): HexTreeFeature => ({ geometry: { coordinates: at }, properties: { id, species, tree } });

describe('the anchors: per species the hexagon with the most species where it is the most recorded tree', () => {
  it('chosen from the hexagons, the generic tree never, a tie to the smaller id', () => {
    const a = treeLabelAnchors([f('a', 40, 'Acer negundo'), f('b', 86, 'Acer platanoides', [1, 2]), f('c', 195, 'Ailanthus altissima'), f('d', 30, 'Robinia pseudoacacia'), f('e', 30, 'Robinia pseudoacacia'), f('g', 300, null)], HEX_TREES);
    expect(a.map((x) => [x.model, x.id, x.species])).toEqual([['artar', 'b', 86], ['salcam', 'd', 30]]);
    expect(a[0].lng).toBe(1);
  });
  // The one hornbeam record was over 250 m, so three species are labeled now
  it('the place\'s file: three labels, Horse chestnut 144, Black locust 99, Maple 86 (no hornbeam at 250 m)', () => {
    const path = new URL('../../../../data/cluj-napoca/species-trees-a.geojson', import.meta.url);
    if (!existsSync(path)) return;
    const a = treeLabelAnchors((JSON.parse(readFileSync(path, 'utf8')) as { features: HexTreeFeature[] }).features, { minM: 420, maxM: 1500 });
    expect(Object.fromEntries(a.map((x) => [x.model, x.species]))).toEqual({ castan: 144, salcam: 99, artar: 86 });
    const max = Math.max(...JSON.parse(readFileSync(path, 'utf8')).features.map((f: { properties: { species: number } }) => f.properties.species));
    for (const x of a) expect(x.hM).toBeCloseTo(420 + (1080 * x.species) / max);
  });
  it('the words: English and the short Romanian names', () => {
    expect(['castan', 'artar', 'carpen', 'salcam'].map((m) => treeLabelText(m, 'en'))).toEqual(['Horse chestnut', 'Maple', 'Hornbeam', 'Black locust']);
    expect(['castan', 'artar', 'carpen', 'salcam'].map((m) => treeLabelText(m, 'ro'))).toEqual(['Castan', 'Arțar', 'Carpen', 'Salcâm']);
  });
});

describe('the placement keeps clear of the legends, the cue box and each other', () => {
  const frame: Box = { x: 77, y: 54, w: 1766, h: 950 };
  it('four trees close together, a legend top left, a legend bottom left, the cue box: every label clear and inside', () => {
    const obstacles: Box[] = [{ x: 77, y: 130, w: 480, h: 110 }, { x: 77, y: 760, w: 300, h: 240 }, { x: 700, y: 900, w: 520, h: 100 }];
    const items = [[600, 420], [640, 430], [560, 440], [620, 460]].map(([x, y], i) => ({ model: `m${i}`, text: 'Horse chestnut', top: [x, y] as [number, number], width: 120 }));
    const p = placeTreeLabels(items, 16, obstacles, frame);
    expect(p).toHaveLength(4);
    for (const a of p) {
      expect(a.clear, a.model).toBe(true);
      for (const o of obstacles) expect(meet(a.box, o)).toBe(false);
      for (const b of p) if (b !== a) expect(meet(a.box, b.box)).toBe(false);
      expect(a.box.x).toBeGreaterThanOrEqual(frame.x); expect(a.box.x + a.box.w).toBeLessThanOrEqual(frame.x + frame.w);
      expect(a.end[1]).toBeLessThan(a.top[1]);   // the pin rises from the tree's top
    }
  });
  it('a tree by the right edge: its label to the left', () => {
    const p = placeTreeLabels([{ model: 'x', text: 'Maple', top: [1820, 500], width: 60 }], 16, [], frame);
    expect(p[0].side).toBe('left'); expect(p[0].clear).toBe(true);
  });
});
