// The watercolour's reading of the view: the map the app shows (registered by MapView), its streets, water,
// green, buildings and trees read as the drawn paper reads them (map/drawn-scene.ts), turned into the engine's lot.
// Kept here so the Play preview and the export find the map without a new prop through the app.
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import type { Lot } from '../core/watercolour/engine/index.js';
import { lotFromView } from '../core/watercolour/lot';
import type { WatercolourLook } from '../core/watercolour/look';
import { drawnInputOf, drawnSourcesReady, setDrawnSources } from './drawn-scene';

let current: { map: MLMap; place: Place } | null = null;

/** MapView's map, for the watercolour (the last one mounted). */
export function useWatercolourMap(map: Ref<MLMap | null>, place: Place) {
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    current = { map: m, place };
    return () => { if (current?.map === m) current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.current, place.id]);
}

export const watercolourMap = () => current;

/** Whether the view's tiles are in (the read waits for them, as the drawn paper's). */
export function watercolourReady(): boolean {
  const c = current;
  return !!c && !!c.map.isStyleLoaded() && !!c.map.areTilesLoaded() && drawnSourcesReady(c.map, c.place.id, {});
}

/** The place's buildings and trees as hidden sources (so their tiles load before the read), as the drawn paper's. */
export function prepareWatercolour() {
  const c = current;
  if (!c) return;
  try { setDrawnSources(c.map, c.place, { enabled: true }); } catch { /* the style is changing: the read goes on without them */ }
}

/** The lot of the view now, for `look` (null without a map). */
export function readWatercolour(look: WatercolourLook): Lot | null {
  const c = current;
  if (!c || !c.map.getStyle()) return null;
  const input = drawnInputOf(c.map, c.place.id, Math.max(look.maxBuildings * 2, 1));
  const boundary = look.boundary ? look.boundary.map((ll) => { const p = c.map.project(ll); return [p.x, p.y] as [number, number]; }) : null;
  return lotFromView(input, look, c.place.id, boundary);
}
