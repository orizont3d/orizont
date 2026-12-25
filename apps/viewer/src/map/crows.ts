// The crows' flock (core/crows.ts, three/crows-layer.ts) on a map: added while fx.crows.enabled is on, its anchors from
// the place's species hexes (GBIF) when it has them, removed otherwise. Standalone (no registry entry yet): after the
// registry split it is wired with one line in map/three-layers/wire-later.ts.
import type { Map as MLMap } from 'maplibre-gl';
import { crowAnchors, crowsLook, nearAnchors, type Anchor } from '../core/crows';
import { dataUrl } from '@orizont3d/data/data';
import type { Place } from '../core/types';

export const CROWS_LAYER = 'three:crows';
// A change of the flock (added, removed, paused) is announced to the pause button (WCAG 2.2.2), as a version number.
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version += 1; for (const l of listeners) l(); };
export const onCrowsChange = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const crowsVersion = () => version;
const layers = new WeakMap<MLMap, { place: string; anchors: Anchor[]; layer: import('../three/crows-layer').CrowsLayer }>();

/** The anchors near the place's centre, from species-hex-a (or species-hex), empty when the look says none or the
 *  file is missing (the flock is then decorative and says so). */
export async function loadCrowAnchors(place: Place, source: 'gbif-a' | 'gbif-b' | 'none', reach: number): Promise<Anchor[]> {
  if (source === 'none') return [];
  const src = place.sources?.[source === 'gbif-a' ? 'species-hex-a' : 'species-hex'] as { url?: string } | undefined;
  if (!src?.url) return [];
  try {
    const r = await fetch(dataUrl(src.url));
    if (!r.ok) return [];
    const fc = (await r.json()) as { features?: never[] };
    // The camera's frame (three/layer-camera.ts, with three.js) loads with the flock, not with the app
    const { localFrame } = await import('../three/layer-camera');
    return nearAnchors(crowAnchors(fc.features ?? [], localFrame({ lng: place.center[0], lat: place.center[1] })), reach);
  } catch { return []; }
}

export async function setCrows(m: MLMap, place: Place, theme: { fx?: unknown }, before?: string) {
  const look = crowsLook(theme);
  const has = layers.get(m);
  if (has && (!look.enabled || has.place !== place.id)) { if (m.getLayer(CROWS_LAYER)) m.removeLayer(CROWS_LAYER); layers.delete(m); changed(); }
  if (!look.enabled) return;
  const again = layers.get(m);
  if (again) { again.layer.setLook(look); if (!m.getLayer(CROWS_LAYER)) m.addLayer(again.layer, before); return; }
  const [{ CrowsLayer }, anchors] = await Promise.all([import('../three/crows-layer'), loadCrowAnchors(place, look.anchors, look.reach)]);
  if (layers.get(m) || !m.getStyle()) return;
  const layer = new CrowsLayer(place.center as [number, number], anchors, look, CROWS_LAYER);
  m.addLayer(layer, before);
  layers.set(m, { place: place.id, anchors, layer });
  changed();
}

/** The anchors the flock uses on this map (for its note), empty when none / no layer. */
export const crowAnchorsOn = (m: MLMap): Anchor[] => layers.get(m)?.anchors ?? [];

/** The keyboard's pause: toggles the flock; true when it is now paused. */
export function toggleCrowsPause(m: MLMap): boolean {
  const l = layers.get(m)?.layer;
  if (!l) return false;
  l.setPaused(!l.isPaused);
  changed();
  return l.isPaused;
}

/** Is there a flock on this map, and is it paused (for the pause button). */
export const crowsOn = (m: MLMap): { present: boolean; paused: boolean } => {
  const l = layers.get(m)?.layer;
  return { present: !!l && !!m.getLayer(CROWS_LAYER), paused: !!l?.isPaused };
};
