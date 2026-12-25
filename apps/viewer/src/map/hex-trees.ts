// The trees on the hexagons of the observations (core/hex-trees.ts), added while a step turns fx.hexTrees on, hidden
// or taken away (its geometry and materials let go, EzTreesLayer.onRemove) when a step turns it off. One bark and one
// leaf InstancedMesh per tree model in use, whatever the number of hexagons. The hexagons of the step's module go
// flat under the trees and come back as the module paints them when the trees leave.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { GENERIC, TREE_MODELS, hexTreesLook, modelLeaf, modelVariant, placeHexTrees, treeHeightM, type HexTreeFeature, type HexTreesLook } from '../core/hex-trees';
import { variantSeed } from '../core/ez-trees';
import { GENERIC_TREE } from '../three/tree-species';
import { showTreeSheet, treeSheetOn } from './tree-sheet';
import { setTreeLabelAnchors, treeLabelAnchors } from '../core/tree-labels';
import { GREEN_RAMP } from '../../../../modules/_shared/species';
import type { Place, Theme } from '../core/types';
import { TREE_LOD } from '../three/trees/tree-lod';
import { hideOrDrop, showKept } from './clip-plan';

export const HEX_TREES_LAYER = 'three:hex-trees';
const layers = new WeakMap<MLMap, { key: string; layer: import('../three/ez-trees-layer').EzTreesLayer }>();
const flattened = new WeakMap<MLMap, string>();
const files = new Map<string, Promise<HexTreeFeature[]>>();
const featuresOf = (url: string) => {
  if (!files.has(url)) files.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : { features: [] })).then((fc: { features?: HexTreeFeature[] }) => fc.features ?? []).catch(() => { files.delete(url); return []; }));
  return files.get(url)!;
};

/** The module's hexagons, under the trees, as a plain 2D fill (a flat extrusion still fought the depth of the trees and striped as the
 *  camera moved): the extrusion hidden, a fill layer on the same source in the green ramp on the species, just under it; back as the module paints them
 *  when the trees leave. */
function paintHexes(m: MLMap, _theme: Theme, moduleId: string, flat: boolean, _color: string) {
  const id = `od:${moduleId}`, flatId = `${id}-flat`;
  const layer = m.getLayer(id);
  if (!layer || layer.type !== 'fill-extrusion') return;
  if (flat) {
    if (!m.getLayer(flatId)) m.addLayer({ id: flatId, type: 'fill', source: (layer as unknown as { source: string }).source, paint: { 'fill-color': ['interpolate', ['linear'], ['coalesce', ['get', 'species'], 0], ...GREEN_RAMP.flat()] as never, 'fill-opacity': 0.85, 'fill-outline-color': '#ffffff' } }, id);
    m.setLayoutProperty(id, 'visibility', 'none');
  } else {
    if (m.getLayer(flatId)) m.removeLayer(flatId);
    m.setLayoutProperty(id, 'visibility', 'visible');
  }
}

export async function setHexTrees(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = hexTreesLook(theme.fx);
  const has = layers.get(m);
  const src = place.sources?.[look.source] as { url?: string } | undefined;
  if (!look.enabled || !src?.url) {
    const was = flattened.get(m);
    if (was) { paintHexes(m, theme, was, false, look.hexColor); flattened.delete(m); }
    hideOrDrop(m, HEX_TREES_LAYER, 'hexTrees', () => { if (m.getLayer(HEX_TREES_LAYER)) m.removeLayer(HEX_TREES_LAYER); layers.delete(m); });
    return;
  }
  paintHexes(m, theme, look.module, true, look.hexColor); flattened.set(m, look.module);
  const key = JSON.stringify([place.id, look]);
  if (has?.key === key) {
    const hidden = !m.getLayer(HEX_TREES_LAYER) || m.getLayoutProperty(HEX_TREES_LAYER, 'visibility') === 'none';
    if (hidden) has.layer.regrow();
    showKept(m, HEX_TREES_LAYER);
    if (!m.getLayer(HEX_TREES_LAYER)) m.addLayer(has.layer, before);
    return;
  }
  const [features, { EzTreesLayer }] = await Promise.all([featuresOf(src.url), import('../three/ez-trees-layer')]);
  if (!m.getStyle() || !features.length) return;
  const placed = placeHexTrees(features, look);
  // 17:50: the species' labels on the map (core/tree-labels.ts), from the same hexagons
  setTreeLabelAnchors(treeLabelAnchors(features, look));
  await import('../three/trees/grow-async').then((g) => g.growVariants(placed.look.variants.map((name, i) => ({ name, seed: variantSeed(placed.look, i), detail: look.detail })))).catch(() => undefined);
  if (!m.getStyle()) return;
  const lod = { ...TREE_LOD, enabled: false };
  const now = layers.get(m);
  if (now) { now.layer.set(placed.trees, placed.look, lod); now.key = key; showKept(m, HEX_TREES_LAYER); if (!m.getLayer(HEX_TREES_LAYER)) m.addLayer(now.layer, before); askThumbs(m, now.layer, look, placed.max); return; }
  const layer = new EzTreesLayer(HEX_TREES_LAYER, placed.trees, placed.look, lod);
  m.addLayer(layer, before);
  layers.set(m, { key, layer });
  askThumbs(m, layer, look, placed.max);
}

/** The legends' pictures of the models on the map, baked once by this layer (its renderer, colors, light),
 *  THUMB_PX tall (the reference trees of the height legend are at most ~120 px at 1080p, ~240 at 4K). A look asked once. */
export const THUMB_PX = 256;
const asked = new Set<string>();
function askThumbs(m: MLMap, layer: import('../three/ez-trees-layer').EzTreesLayer, look: HexTreesLook, max: number) {
  const k = JSON.stringify([look.generic, look.autumn, look.leaf, look.bark, look.ambient, look.sun, look.lift, look.keepLeaves, look.legendView]);
  const sheet = typeof location !== 'undefined' && treeSheetOn(location.search) ? () => showTreeSheet(m, [...Object.keys(TREE_MODELS).filter((x) => ['artar', 'castan', 'carpen', 'salcam'].includes(x)), GENERIC].map((x) => ({ key: modelVariant(x, look), label: x === GENERIC ? GENERIC_TREE.en : TREE_MODELS[x].en, color: x === GENERIC ? look.leaf : modelLeaf(x, look) })), [treeHeightM(max, max, look), treeHeightM(0, max, look)]) : undefined;
  if (asked.has(k)) { sheet?.(); return; }
  asked.add(k);
  layer.wantThumbs(THUMB_PX, undefined, sheet, look.legendView);
}

/** For the checks: the trees layer's numbers on this map (trees, draws, triangles), null when it is not on. */
export const hexTreesStats = (m: MLMap) => layers.get(m)?.layer.stats() ?? null;
