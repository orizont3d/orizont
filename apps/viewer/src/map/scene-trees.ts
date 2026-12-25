// The stylized trees of a scene (core/scene-trees.ts, three/scene-trees-layer.ts) on a map: added while a step turns
// fx.sceneTrees on, taken away otherwise. A group's places come from one of the place's GeoJSON sources (fetched once
// per page, with the smell module's profile rule), from points written in the look, or from a vector source's points
// in view (read when the map rests). A missing source or a failed fetch stands no tree (null over wrong). Wired with
// one line in map/three-layers/wire-later.ts.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { PROFILE } from '../core/profile';
import { pointsOf, polygonsOf, scatterIn, sceneTreesLook, sceneTreesOf, type FeatureLike, type SceneTreeGroup, type SceneTreesLook } from '../core/scene-trees';
import type { Place, Theme } from '../core/types';
import { hideOrDrop, showKept } from './clip-plan';
import { qualityLevel } from './quality';
import { addSource } from './style-layers';
import { newRequest } from './latest-request';
import { latest } from './three-layers/road-effects';
import { groundsGone, groundsLive, type GroundUser } from '../three/terrain-ground';

export const SCENE_TREES_LAYER = 'three:scene-trees';
const PROBE = 'fx:scene-trees-probe';

interface Held { key: string; layer: import('../three/scene-trees-layer').SceneTreesLayer; points: [number, number][][]; onIdle?: () => void; onData?: (e: { sourceId?: string; isSourceLoaded?: boolean }) => void; user?: GroundUser }
const layers = new WeakMap<MLMap, Held>();
const files = new Map<string, Promise<FeatureLike[]>>();

/** A GeoJSON source's features, fetched once per page (a failed fetch is not kept). */
export function sceneFeatures(url: string): Promise<FeatureLike[]> {
  let p = files.get(url);
  if (!p) {
    p = fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : { features: [] })).then((fc: { features?: FeatureLike[] }) => fc.features ?? []).catch(() => { files.delete(url); return []; });
    files.set(url, p);
  }
  return p;
}

/** The smell module's rule: the commercial build leaves the level B records out, the public one the commercial-only. */
export const inProfile = (f: FeatureLike) => (PROFILE === 'commercial' ? f.properties?.tier !== 'B' : (f.properties?.profile ?? '') !== 'commercial');

async function groupPoints(place: Place, g: SceneTreeGroup, look: SceneTreesLook): Promise<[number, number][]> {
  const own: [number, number][] = Array.isArray(g.at) ? g.at.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
  const src = g.source ? (place.sources?.[g.source] as { url?: string; kind?: string } | undefined) : undefined;
  if (!src?.url || src.kind !== 'geojson') return own;
  const features = (await sceneFeatures(src.url)).filter(inProfile);
  if (g.scatter) return [...own, ...scatterIn(polygonsOf(features, g.where), g.scatter.near, g.scatter.radius, g.scatter.spacing, g.max ?? look.max, look.seed)];
  return [...own, ...pointsOf(features, g.where, g.month)];
}

function drop(m: MLMap) {
  const has = layers.get(m);
  if (has?.onIdle) m.off('idle', has.onIdle);
  if (has?.onData) m.off('sourcedata', has.onData);
  if (has?.user) groundsGone(m, has.user);
  if (m.getLayer(SCENE_TREES_LAYER)) m.removeLayer(SCENE_TREES_LAYER);
  if (m.getLayer(PROBE)) m.removeLayer(PROBE);
  layers.delete(m);
}

export async function setSceneTrees(m: MLMap, place: Place, theme: Theme, before?: string) {
  const latestCall = newRequest(m, 'scene-trees');
  const look = sceneTreesLook(theme.fx);
  if (!look.enabled || !look.groups.length) { hideOrDrop(m, SCENE_TREES_LAYER, 'sceneTrees', () => drop(m)); return; }
  const ink = look.outline || theme.ui?.['text-primary'] || theme.palette?.ink || '#161616';
  const draw = { ...look, ink };
  const key = JSON.stringify([place.id, PROFILE, look.groups, look.max, look.size, look.seed]);
  const has = layers.get(m);
  if (has?.key === key) {
    const hidden = !m.getLayer(SCENE_TREES_LAYER) || m.getLayoutProperty(SCENE_TREES_LAYER, 'visibility') === 'none';
    has.layer.set(sceneTreesOf(look, has.points, qualityLevel(m)), draw, hidden);
    showKept(m, SCENE_TREES_LAYER);
    if (!m.getLayer(SCENE_TREES_LAYER)) m.addLayer(has.layer, m.getLayer('three:petals') ? 'three:petals' : before);
    return;
  }
  const [points, { SceneTreesLayer }] = await Promise.all([Promise.all(look.groups.map((g) => groupPoints(place, g, look))), import('../three/scene-trees-layer')]);
  if (!m.getStyle()) return;
  // The look may have changed while the files loaded: only the latest request draws (a newer call on this map,
  // or the map's current props, not this call's own theme compared with itself).
  const cur = latest(m), now = sceneTreesLook((cur.theme ?? theme).fx);
  if (!latestCall() || !now.enabled || JSON.stringify([(cur.theme ? cur.place : place).id, PROFILE, now.groups, now.max, now.size, now.seed]) !== key) return;
  drop(m);
  const layer = new SceneTreesLayer(SCENE_TREES_LAYER, sceneTreesOf(look, points, qualityLevel(m)), draw);
  const held: Held = { key, layer, points };
  // The mapped trees that are not the step's data (a vector source): its points in view, read when the map rests. The
  // source draws nothing of its own here; a transparent layer keeps its tiles loaded.
  const tiled = look.groups.map((g, i) => ({ g, i })).filter((x) => x.g.tiles && place.sources?.[x.g.tiles!]);
  if (tiled.length) {
    const first = tiled[0].g;
    addSource(m, place, first.tiles!);
    const source = `${place.id}/${first.tiles}`;
    if (m.getSource(source) && !m.getLayer(PROBE)) m.addLayer({ id: PROBE, type: 'circle', source, 'source-layer': first.sourceLayer ?? first.tiles!, minzoom: look.minZoom, paint: { 'circle-radius': 1, 'circle-opacity': 0 } }, before);
    held.onIdle = () => {
      if (!m.getLayer(SCENE_TREES_LAYER) || m.getZoom() < look.minZoom) return;
      let changed = false;
      for (const { g, i } of tiled) {
        const id = `${place.id}/${g.tiles}`;
        if (!m.getSource(id)) continue;
        const b = m.getBounds();
        const found = pointsOf(m.querySourceFeatures(id, { sourceLayer: g.sourceLayer ?? g.tiles! }) as unknown as FeatureLike[]).filter((p) => b.contains(p)).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        if (found.length !== held.points[i].length || found.some((p, k) => p[0] !== held.points[i][k][0] || p[1] !== held.points[i][k][1])) { held.points[i] = found; changed = true; }
      }
      if (changed) layer.set(sceneTreesOf(sceneTreesLook(theme.fx), held.points, qualityLevel(m)), draw);
    };
    m.on('idle', held.onIdle);
    // Also when the source's tiles are in (a moving map sends no 'idle'), and before each export frame.
    const onIdle = held.onIdle;
    held.onData = (e) => { if (e.sourceId === source && e.isSourceLoaded) onIdle(); };
    m.on('sourcedata', held.onData);
    held.user = { refresh: onIdle, ready: () => true };
    groundsLive(m, held.user);
  }
  // Under the petals when they are on: a petal is drawn over the crown it leaves.
  m.addLayer(layer, m.getLayer('three:petals') ? 'three:petals' : before);
  layers.set(m, held);
}

/** For the checks: how many trees each group stands on this map (null when the layer is not on). */
export const sceneTreesCount = (m: MLMap) => layers.get(m)?.points.map((p) => p.length) ?? null;
