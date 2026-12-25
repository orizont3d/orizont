// The dimension lines on the map: one layer per map, loaded on first use; the lines stand at the look's `at`
// or the story step's focus, their measures read from the place's manifest (core/dimensions.ts).
import { useEffect, type RefObject as Ref } from 'react';
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import { dimensionsFor, type DimensionsLook } from '../core/dimensions';
import { dataUrl } from '@orizont3d/data/data';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import type { DimensionsLayer } from '../three/dimensions-layer';
import { firstLabel } from './streets';
import { orderThree } from './three-layers';

const layerOf = new WeakMap<MLMap, DimensionsLayer>();
const manifests = new Map<string, Promise<Manifest | null>>();

/** The place's manifest, read once per place. */
function manifestOf(placeId: string): Promise<Manifest | null> {
  let p = manifests.get(placeId);
  if (!p) {
    p = fetch(dataUrl(`data/${placeId}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    manifests.set(placeId, p);
  }
  return p;
}

async function dimensionsLayer(m: MLMap): Promise<DimensionsLayer | null> {
  const has = layerOf.get(m);
  // A new style (a theme change) drops the custom layers: the same layer is added again.
  if (has && !m.getLayer(has.id) && m.getStyle()) { m.addLayer(has, firstLabel(m)); orderThree(m, firstLabel(m)); }
  if (has) return has;
  const { DimensionsLayer } = await import('../three/dimensions-layer');
  if (layerOf.get(m) || !m.getStyle()) return layerOf.get(m) ?? null;
  const layer = new DimensionsLayer();
  m.addLayer(layer, firstLabel(m));
  orderThree(m, firstLabel(m));
  layerOf.set(m, layer);
  return layer;
}

/** fx.dimensions on a map: drawn while the look is on, taken off when it goes. Nothing is loaded while it is off. */
export function useDimensions(map: Ref<MLMap | null>, look: DimensionsLook, placeId: string, storyFx: FeatureCollection | undefined) {
  const focus = storyFx?.features.find((f) => f.properties?.kind === 'focus')?.geometry;
  const at = look.at ?? (focus && focus.type === 'Point' ? (focus.coordinates as [number, number]) : null);
  const lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en';
  const key = JSON.stringify([look, at, placeId, lang]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!look.enabled || !at) { layerOf.get(m)?.set(null, null, look.color, look.opacity); return; }
    let gone = false;
    void Promise.all([manifestOf(placeId), dimensionsLayer(m)]).then(([manifest, layer]) => {
      if (gone || !layer) return;
      const alt = m.getTerrain() ? (m.queryTerrainElevation(at) ?? 0) : 0;
      layer.set(dimensionsFor(look, manifest, lang), { lng: at[0], lat: at[1], alt }, look.color, look.opacity);
    });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
