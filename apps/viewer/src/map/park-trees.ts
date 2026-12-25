// The new park's procedural trees (ez-tree) on the hero car park's footprint (fx.parkTrees.src), added the first
// time a step turns fx.parkTrees on, rebuilt when its look changes, taken away when a step turns it off. Its code
// (the generator included) loads only then.
import { hideOrDrop, showKept } from './clip-plan';
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { parkAlleyTreesIn, parkTreesIn, parkTreesLook, polygonsOf } from '../core/ez-trees';
import { carLiftLook } from '../core/car-lift';
import type { Place, Theme } from '../core/types';
import { PARK_ALLEYS, keepParkGround } from './park-grow';
import { treeLodLook } from '../three/trees/tree-lod';
import { treeLodAt } from '../core/gpu-tier';
import { tierQualityLevel } from './quality';
import { cutByRamp } from './park-ramp-cut';
import { parkTreesKey, treesGone, treesLive } from './trees-ready';

const ID = 'three:park-trees';
const layerOf = new WeakMap<MLMap, { layer: import('../three/ez-trees-layer').EzTreesLayer; key: string }>();
const footprints = new Map<string, Promise<ReturnType<typeof polygonsOf>>>();
export const footprintOf = (src: string) => {
  if (!footprints.has(src)) footprints.set(src, fetch(dataUrl(src)).then((r) => (r.ok ? r.json() : null)).then(polygonsOf).catch(() => []));
  return footprints.get(src)!;
};

const grows = (look: ReturnType<typeof parkTreesLook>, ms = 4000) => import('../three/trees/grow-async').then((g) => g.growVariants(look.variants.map((name, i) => ({ name, seed: look.seed + i, detail: look.detail })), ms));
/** The clip's park looks prepared ahead (map/street-trees.ts prewarmTrees): the footprint read, the variants grown. */
export async function prewarmParkTrees(fxs: (Record<string, unknown> | undefined)[]) {
  for (const fx of fxs) {
    const look = parkTreesLook(fx);
    if (look.enabled) await Promise.all([footprintOf(look.src), grows(look, 12000)]).catch(() => undefined);
  }
}

/** The alleys as light gravel strokes on the lawn (look.layout 'alleys' or 'plan'), under the trees and the 3D layers. */
function setAlleys(m: MLMap, lines: [number, number][][] | null) {
  if (!lines?.length) { if (m.getLayer(PARK_ALLEYS)) m.setLayoutProperty(PARK_ALLEYS, 'visibility', 'none'); return; }
  const data = { type: 'FeatureCollection' as const, features: lines.map((l) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l } })) };
  if (!m.getSource(PARK_ALLEYS)) m.addSource(PARK_ALLEYS, { type: 'geojson', data });
  else (m.getSource(PARK_ALLEYS) as import('maplibre-gl').GeoJSONSource).setData(data);
  if (!m.getLayer(PARK_ALLEYS)) m.addLayer({ id: PARK_ALLEYS, type: 'line', source: PARK_ALLEYS, layout: { 'line-join': 'round', 'line-cap': 'round' },
    // about 3 m wide on the ground (a park's gravel path), never thinner than a pixel
    paint: { 'line-color': '#e9dfc4', 'line-opacity': 0.95, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 14, 0.8, 16, 2.4, 17, 4.2, 18, 8.4, 19, 16.8] as never } });
  m.setLayoutProperty(PARK_ALLEYS, 'visibility', 'visible');
  keepParkGround(m);
}
const alleysOf = new WeakMap<MLMap, [number, number][][]>();
/** The trees and the alleys for a look: the grid, or (layout 'alleys') the alleys clear of the landing pad and 3 m off
 *  the buildings round the park (read from the place's buildings archive when it is given). */
async function layoutOf(polys: Awaited<ReturnType<typeof footprintOf>>, look: ReturnType<typeof parkTreesLook>, fx: Record<string, unknown> | undefined, place?: Place) {
  if (look.layout === 'plan') {
    // The planting study's plan (core/park-plan.ts), 20 m clear of the ramp's entrance: the ramp's plan when it
    // is already found, else the outline's point nearest fx.parkRamp.near (the ramp itself is cut out below as well)
    const [{ parkPlanIn, rampAnchor }, { parkRampLook, parkRampNow, rampFrame }] = await Promise.all([import('../core/park-plan'), import('../core/park-ramp')]);
    const rl = parkRampLook(fx), rp = parkRampNow();
    const ramp = !rl.enabled ? null : rp ? { at: rp.at, end: rampFrame(rp).from([rp.length + rp.tunnel, 0]) } : (() => { const a = rampAnchor(polys, rl.near); return a ? { at: a } : null; })();
    const all = polys.flatMap((p) => p[0] ?? []);
    const c: [number, number] = all.length ? [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length] : [0, 0];
    const blds = place ? await import('./street-trees').then((x) => x.buildingsNear(place, c, 300)).catch(() => []) : [];
    return parkPlanIn(polys, look, blds, ramp);
  }
  if (look.layout !== 'alleys') return { trees: parkTreesIn(polys, look), alleys: null };
  const lift = carLiftLook(fx), all = polys.flatMap((p) => p[0] ?? []);
  const c: [number, number] = all.length ? [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length] : lift.at;
  const blds = place ? await import('./street-trees').then((x) => x.buildingsNear(place, c, 300)).catch(() => []) : [];
  return parkAlleyTreesIn(polys, look, lift.enabled ? lift.at : null, blds);
}

export async function setParkTrees(m: MLMap, theme: Pick<Theme, 'fx'>, before?: string, place?: Place) {
  const look = parkTreesLook(theme.fx as Record<string, unknown> | undefined);
  const has = layerOf.get(m);
  const key = parkTreesKey(theme.fx as Record<string, unknown> | undefined);
  if (!look.enabled || key === null) { setAlleys(m, null); if (has) treesGone(has.key); hideOrDrop(m, ID, 'parkTrees', () => { if (has && m.getLayer(ID)) m.removeLayer(ID); layerOf.delete(m); }); return; }
  setAlleys(m, look.layout === 'alleys' || look.layout === 'plan' ? alleysOf.get(m) ?? null : null);
  // The tier's tree detail only with `?f=gpu-tier` (level 0 without it: the story's look, as before)
  const lod = treeLodAt(tierQualityLevel(m), treeLodLook(theme.fx as Record<string, unknown> | undefined));
  if (has?.key === key) { showKept(m, ID); if (!m.getLayer(ID)) m.addLayer(has.layer, before); treesLive(key, has.layer.settled); return; }
  const [polys, { EzTreesLayer }] = await Promise.all([footprintOf(look.src), import('../three/ez-trees-layer'), grows(look)]);
  if (!m.getStyle()) return;
  const laid = await layoutOf(polys, look, theme.fx as Record<string, unknown> | undefined, place);
  if (!m.getStyle()) return;
  // None on the ramp to the underground car park (map/park-ramp-cut.ts), now and when it is found later
  const { trees, alleys } = cutByRamp(m, laid, (t, a) => { const l = layerOf.get(m); if (!l) return; l.layer.set(t, look, lod); if (a) alleysOf.set(m, a); setAlleys(m, a); });
  if (alleys) alleysOf.set(m, alleys); else alleysOf.delete(m);
  setAlleys(m, alleys);
  const now = layerOf.get(m);
  if (now) { treesGone(now.key); now.layer.set(trees, look, lod); now.key = key; showKept(m, ID); if (!m.getLayer(ID)) m.addLayer(now.layer, before); treesLive(key, now.layer.settled); return; }
  const layer = new EzTreesLayer(ID, trees, look, lod);
  m.addLayer(layer, before);
  layerOf.set(m, { layer, key });
  treesLive(key, layer.settled);
}
