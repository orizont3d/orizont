// The trees on the hexagons of the observations: the species-to-model mapping, the height scale, where the
// trees stand, the flat hexagons under them, and the legend's reference trees and model rows.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import deschis from '../../../../modules/viata-deschis/index';
import { SPECIES } from '../three/trees/species';
import { EzTreesLayer, GROW_FROM, LEAF_KEEP, growShare, treeMaterialStats } from '../three/ez-trees-layer';
import { TREE_LOD } from '../three/trees/tree-lod';
import { Color } from 'three';
import { treeLegendLayout } from '../ui/tree-legend';
import { drawStepLegend } from '../ui/clip-overlay/step-legend-draw';
import { GENERIC, HEX_TREES, TREE_MODELS, flatHexPaint, hexTreesLook, modelLeaf, modelOf, placeHexTrees, treeHeightM, treeModelRows, type HexTreeFeature } from './hex-trees';
import { ELEVATE_EPS, FLAT_EXTRA, heightPx } from './kit-layers';
import { stepLegendItems } from './step-legend';

const feat = (id: string, species: number | null, tree: string | null, at: [number, number] = [23.6, 46.77]): HexTreeFeature => ({ geometry: { coordinates: at }, properties: { id, species, tree, generic: !tree } });

describe('the tree model of a hexagon', () => {
  it('every model is one of the app\'s tree species, with its colors', () => {
    for (const [k, m] of Object.entries(TREE_MODELS)) {
      expect(SPECIES[k], k).toBeTruthy();
      expect(SPECIES[k].latin.startsWith(m.genus), k).toBe(true);
      expect([m.summer, m.autumn]).toEqual([SPECIES[k].summer, SPECIES[k].autumn]);
    }
  });
  it('the species\' own model, else its genus\', else the generic tree; no record says so', () => {
    expect(modelOf('Acer platanoides')).toEqual({ model: 'artar', by: 'species' });
    expect(modelOf('Aesculus hippocastanum')).toEqual({ model: 'castan', by: 'species' });
    expect(modelOf('Carpinus betulus')).toEqual({ model: 'carpen', by: 'species' });
    expect(modelOf('Acer negundo')).toEqual({ model: 'artar', by: 'genus' });
    expect(modelOf('Quercus petraea')).toEqual({ model: 'stejar', by: 'genus' });
    expect(modelOf('Robinia pseudoacacia')).toEqual({ model: 'salcam', by: 'species' });   // The black locust has its model
    expect(modelOf('Ailanthus altissima')).toEqual({ model: GENERIC, by: 'no-model' });
    expect(modelOf(null)).toEqual({ model: GENERIC, by: 'no-record' });
    expect(modelOf(undefined).by).toBe('no-record');
  });
});

describe('the height of a tree is the hexagon\'s number of species', () => {
  it('linear between the two heights of the look, the most species the tallest, no count the lowest', () => {
    expect(treeHeightM(195, 195)).toBe(HEX_TREES.maxM);
    expect(treeHeightM(null, 195)).toBe(HEX_TREES.minM);
    expect(treeHeightM(0, 195)).toBe(HEX_TREES.minM);
    const half = treeHeightM(97.5, 195);
    expect(half).toBeCloseTo((HEX_TREES.minM + HEX_TREES.maxM) / 2);
    expect(treeHeightM(100, 195) - treeHeightM(50, 195)).toBeCloseTo(treeHeightM(150, 195) - treeHeightM(100, 195));
    expect(treeHeightM(400, 195)).toBe(HEX_TREES.maxM);          // never over the maximum of the data
    expect(treeHeightM(21, 0)).toBe(HEX_TREES.minM);             // no maximum known: no scale is invented
    expect(treeHeightM(195, 195, { minM: 50, maxM: 500 })).toBe(500);
  });
  it('one tree per hexagon at its center, on the flat hexagon, a draw pair per model in use', () => {
    const fs = [feat('a', 195, 'Acer negundo'), feat('b', 21, 'Robinia pseudoacacia'), feat('c', null, null), feat('d', 40, 'Carpinus betulus'), feat('e', 12, 'Acer platanoides')];
    const p = placeHexTrees(fs, HEX_TREES);
    expect(p.trees).toHaveLength(5);
    expect(p.max).toBe(195);
    expect(p.look.variants).toEqual(['artar', 'carpen', 'salcam', HEX_TREES.generic]);
    expect(p.trees.map((t) => p.look.variants[t.variant])).toEqual(['artar', 'salcam', HEX_TREES.generic, 'carpen', 'artar']);
    expect(p.trees.map((t) => t.h)).toEqual([HEX_TREES.maxM, treeHeightM(21, 195), HEX_TREES.minM, treeHeightM(40, 195), treeHeightM(12, 195)]);
    for (const t of p.trees) { expect([t.lng, t.lat]).toEqual([23.6, 46.77]); expect(t.z).toBe(ELEVATE_EPS + FLAT_EXTRA); }
    expect(p.byModel).toEqual({ artar: 2, carpen: 1, salcam: 1, [GENERIC]: 1 });
    expect(p.byMatch).toEqual({ species: 3, genus: 1, 'no-model': 0, 'no-record': 1 });
    // the same hexagon turns the same way on every run
    expect(placeHexTrees(fs, HEX_TREES).trees.map((t) => t.rot)).toEqual(p.trees.map((t) => t.rot));
  });
  it('the place\'s file, when the data is here: a tree on every hexagon, the counts as the pipeline printed them', () => {
    const path = new URL('../../../../data/cluj-napoca/species-trees-a.geojson', import.meta.url);
    if (!existsSync(path)) return;
    const fc = JSON.parse(readFileSync(path, 'utf8')) as { features: HexTreeFeature[] };
    const p = placeHexTrees(fc.features, HEX_TREES);
    expect(p.trees).toHaveLength(fc.features.length);
    expect(Object.values(p.byMatch).reduce((a, b) => a + b, 0)).toBe(fc.features.length);
    expect(p.byMatch['no-record']).toBe(fc.features.filter((f) => f.properties.generic).length);
    expect(Math.max(...p.trees.map((t) => t.h))).toBe(HEX_TREES.maxM);
  });
});

describe('the hexagons under the trees', () => {
  const theme = { mode: 'light', palette: { ink: '#111' }, ui: {} } as never;
  it('are low, flat and one color while fx.hexTrees is on, and as before without it', () => {
    const flat = (deschis.layers({ ...(theme as object), fx: { hexTrees: { enabled: true } } } as never, undefined)[0] as { type: string; paint: Record<string, unknown> });
    expect(flat.type).toBe('fill-extrusion');
    expect(flat.paint).toEqual(flatHexPaint());
    expect(flat.paint['fill-extrusion-height']).toBe(ELEVATE_EPS + FLAT_EXTRA);
    expect(flat.paint['fill-extrusion-base']).toBe(ELEVATE_EPS);
    expect(typeof flat.paint['fill-extrusion-color']).toBe('string');
    expect(flat.paint['fill-extrusion-opacity']).toBe(1);
    const tall = (deschis.layers(theme, undefined)[0] as { paint: Record<string, unknown> }).paint;
    expect(Array.isArray(tall['fill-extrusion-height'])).toBe(true);
    expect(hexTreesLook({ hexTrees: { enabled: true, hexColor: '#ddeecc' } }).hexColor).toBe('#ddeecc');
    expect(hexTreesLook(undefined).enabled).toBe(false);
  });
});

describe('the trees grow once, then the map rests', () => {
  it('from a sapling to the full height, eased, 1 from the end on; no wind in the look', () => {
    expect(growShare(0, 0.6)).toBe(GROW_FROM);
    expect(growShare(0.6, 0.6)).toBe(1);
    expect(growShare(5, 0.6)).toBe(1);
    expect(growShare(0.3, 0)).toBe(1);
    let last = 0; for (let t = 0; t <= 0.6; t += 0.05) { const k = growShare(t, 0.6); expect(k).toBeGreaterThanOrEqual(last); last = k; }
    expect(HEX_TREES.wind).toBe(0);
    expect(HEX_TREES.grow).toBe(0.6);
  });
});

describe('the layer of the trees', () => {
  it('one bark and one leaf instanced mesh per model whatever the number of hexagons, all let go on removal', () => {
    const fs = Array.from({ length: 40 }, (_, i) => feat(`h${i}`, 5 + i, i % 5 === 0 ? 'Acer negundo' : i % 7 === 0 ? 'Carpinus betulus' : null, [23.5 + i * 0.01, 46.77]));
    const p = placeHexTrees(fs, HEX_TREES);
    const before = treeMaterialStats().sets;
    const layer = new EzTreesLayer('three:hex-trees-test', p.trees, p.look, { ...TREE_LOD, enabled: false });
    const st = layer.stats();
    expect(st.trees).toBe(40);
    expect(p.look.variants).toHaveLength(3);
    expect(st.draws).toBe(2 * 3);
    layer.onRemove();
    expect(treeMaterialStats().sets).toBe(before);
  });
  it('every tree of a species exactly its November color (no spread), the generic tree the look\'s gray-green, trunks dark; a neutral white light', () => {
    const fs = Array.from({ length: 12 }, (_, i) => feat(`c${i}`, 5 + i, i % 3 === 0 ? 'Acer platanoides' : i % 3 === 1 ? 'Robinia pseudoacacia' : null, [23.5 + i * 0.013, 46.77 + i * 0.002]));
    const p = placeHexTrees(fs, HEX_TREES);
    const layer = new EzTreesLayer('three:hex-trees-colors', p.trees, p.look, { ...TREE_LOD, enabled: false }) as unknown as { meshes: import('three').InstancedMesh[]; ambient: import('three').AmbientLight; sun: import('three').DirectionalLight; onRemove(): void };
    const want = (hex: string) => new Color(hex);
    p.look.variants.forEach((name, s) => {
      const leaf = layer.meshes[2 * s + 1].instanceColor!.array as Float32Array, w = want(name === 'artar' ? SPECIES.artar.autumn : name === 'salcam' ? SPECIES.salcam.autumn : HEX_TREES.leaf);
      for (let i = 0; i < leaf.length; i += 3) { expect(leaf[i]).toBeCloseTo(w.r, 4); expect(leaf[i + 1]).toBeCloseTo(w.g, 4); expect(leaf[i + 2]).toBeCloseTo(w.b, 4); }
    });
    expect(layer.ambient.color.getHexString()).toBe('ffffff'); expect(layer.ambient.intensity).toBe(HEX_TREES.ambient);
    expect(layer.sun.color.getHexString()).toBe('ffffff');
    layer.onRemove();
  });
  it('17:34: the far leaf cards keep their crown, a material of its own (the other days untouched)', () => {
    const p = placeHexTrees([feat('k', 10, null)], HEX_TREES);
    const layer = new EzTreesLayer('three:hex-trees-keep', p.trees, p.look, { ...TREE_LOD, enabled: false }) as unknown as { mats: { leaf: import('three').MeshLambertMaterial }; onRemove(): void };
    expect(layer.mats.leaf.customProgramCacheKey()).toBe('ez-leaves-wind-r4-keep');
    const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>\n#include <lights_fragment_end>' };
    layer.mats.leaf.onBeforeCompile(sh as never, undefined as never);
    expect(sh.fragmentShader).toContain('dFdx(vMapUv');
    expect(sh.fragmentShader).toContain(`* ${LEAF_KEEP.toFixed(2)}`);
    layer.onRemove();
    const day8 = new EzTreesLayer('three:story-keep', p.trees, { ...p.look, keepLeaves: undefined }, { ...TREE_LOD, enabled: false }) as unknown as { mats: { leaf: import('three').MeshLambertMaterial }; onRemove(): void };
    expect(day8.mats.leaf.customProgramCacheKey()).toBe('ez-leaves-wind-r4');
    day8.onRemove();
  });
});

describe('the legend of the trees', () => {
  const cam = { zoom: 12.3, lat: 46.765, pitch: 56 };
  const stats: Record<string, number> = { 'species.a_max_species': 195, 'species.trees_a_genus_acer': 9, 'species.trees_a_genus_aesculus': 2, 'species.trees_a_genus_carpinus': 1, 'species.trees_a_genus_robinia': 28 };
  const stat = (k: string) => stats[k];
  const spec = { title: { en: 'Species recorded per hexagon (GBIF)', ro: 'Specii notate pe hexagon (GBIF)' }, extra: [
    { label: { en: 'Tree height, species recorded', ro: 'Înălțimea copacului, specii notate' }, kind: 'trees', trees: { maxFrom: 'species.a_max_species', unit: { en: 'species', ro: 'specii' } } },
    { label: { en: '', ro: '' }, kind: 'tree-models', treeModels: { statPrefix: 'species.trees_a_genus_' } },
    { label: { en: 'Each tree shows the most recorded tree species in its hexagon; its height is the number of species recorded, not the tree\'s height.', ro: 'x' }, kind: 'text' },
  ] };
  it('reference trees at the heights of the map\'s scale, the largest the real maximum', () => {
    const rows = stepLegendItems(spec, () => [], 'en', cam, { stat });
    const t = rows[0].trees!;
    expect(t[0].value).toBe(195);
    expect(t.map((x) => x.value)).toEqual([195, 100, 50, 20, 10]);
    for (const x of t) expect(x.h).toBeCloseTo(heightPx(treeHeightM(x.value, 195), cam.zoom, cam.lat, cam.pitch));
    expect(rows[0].unit).toBe('species');
    expect(rows[0].max).toEqual({ value: 195, text: '195 species' });
    // measured on the map when the frame can: the others in proportion to their own height
    const m = stepLegendItems(spec, () => [], 'en', cam, { stat, metresPx: (metres) => metres / 10 });
    expect(m[0].trees![0].h).toBeCloseTo(HEX_TREES.maxM / 10);
    expect(m[0].trees![1].h).toBeCloseTo(treeHeightM(100, 195) / 10);
    expect(m[0].scale).toBe(1);
    // the layout keeps the largest and drops a value whose line would touch a larger one's
    const lay = treeLegendLayout(t, 1, 16);
    expect(lay.at[0].value).toBe(195);
    expect(lay.at.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < lay.at.length; i++) expect(lay.at[i].top - lay.at[i - 1].top).toBeGreaterThanOrEqual(16 * 1.4);
  });
  it('no maximum in the manifest: no reference tree is invented', () => {
    const rows = stepLegendItems(spec, () => [], 'en', cam, { stat: () => undefined });
    expect(rows[0].trees).toBeUndefined();
  });
  it('a row per model the manifest counts (common name and genus), then the generic tree', () => {
    expect(treeModelRows(stat, 'species.trees_a_genus_', 'en').map((r) => r.label)).toEqual(['Maple (Acer)', 'Horse chestnut (Aesculus)', 'Hornbeam (Carpinus)', 'Black locust (Robinia)', 'Generic tree']);
    expect(treeModelRows(stat, 'species.trees_a_genus_', 'ro').map((r) => r.label)).toEqual(['Arțar (Acer)', 'Castan sălbatic (Aesculus)', 'Carpen (Carpinus)', 'Salcâm (Robinia)', 'Copac generic']);
    expect(treeModelRows(stat, 'species.trees_a_genus_', 'en').at(-1)!.color).toBe(HEX_TREES.leaf);
    expect(modelLeaf('artar', { autumn: 0, leaf: '#000000' })).toBe(TREE_MODELS.artar.summer);
    expect(modelLeaf('artar', { autumn: 1, leaf: '#000000' })).toBe(TREE_MODELS.artar.autumn);
    const rows = stepLegendItems(spec, () => [], 'en', cam, { stat });
    expect(rows.map((r) => r.label).slice(1, 6)).toEqual(['Maple (Acer)', 'Horse chestnut (Aesculus)', 'Hornbeam (Carpinus)', 'Black locust (Robinia)', 'Generic tree']);
    expect(rows.at(-1)!.kind).toBe('text');
  });
  it('the step draws it: the swatch legend with the models and the note, and the reference trees', () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, { get(_t, k: string) { if (k === 'measureText') return (t: string) => ({ width: String(t).length * 8 }); return (...a: unknown[]) => { if (k === 'fillText') calls.push(String(a[0])); }; }, set() { return true; } });
    const colors = { panel: '#fff', border: '#ccc', text: '#111', secondary: '#555', accent: '#2a2', ui: 'sans-serif', mono: 'monospace', bg: '#fff' } as never;
    const step = { duration: 16, cam: [23.585, 46.765, 12.3, -15, 56], fx: { hexTrees: { enabled: true }, stepLegend: spec } } as never;
    const manifest = { species: { stats: { a_max_species: 195, a_max_lng: 23.586, a_max_lat: 46.763, trees_a_genus_acer: 9, trees_a_genus_aesculus: 2, trees_a_genus_carpinus: 1 } } } as never;
    for (const [format, w, h] of [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]] as const) {
      calls.length = 0;
      // a projection that throws must not take the legend (or the rest of the frame) with it
      const drew = drawStepLegend(ctx as never, w, h, format, { step, clip: { theme: 'civic-verde', place: 'cluj-napoca', steps: [step] } as never, time: 8, startNow: 0, quiet: 1, lang: 'en', colors, rows: 1, f: { cam: [23.585, 46.765, 12.3, -15, 56], manifest, mapSize: [w, h], projectPrism: () => { throw new Error('no matrix'); } } });
      expect(drew).toBe(true);
      expect(calls).toContain('Species recorded per hexagon (GBIF)');
      expect(calls).toContain('Maple (Acer)');
      expect(calls).toContain('Generic tree');
      expect(calls).toContain('Tree height, species recorded');
      expect(calls).toContain('195 species');
    }
  });
});
