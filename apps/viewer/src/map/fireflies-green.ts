// The generic fireflies (fx.fireflies.over "green"), illustrative: a few warm green-yellow points hovering slowly over
// green areas, on the export's clock, still under reduced motion (three/fireflies-layer.ts, one Points). The areas:
// the polygons of fx.fireflies.src or, without one, the basemap's parks in view (OpenMapTiles `park`, ODbL). No
// firefly count is known anywhere: the label says illustrative.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { dataUrl } from '@orizont3d/data/data';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { vectorSource } from './streets';

export const GREEN_FIREFLIES = 'three:fireflies-green';
const layerOf = new WeakMap<MLMap, import('../three/fireflies-layer').FirefliesLayer>();
const filesOf = new Map<string, [number, number][][][]>();

type Poly = [number, number][][];
const polysOf = (g: GeoJSON.Geometry | null | undefined): Poly[] => (g ? (polygonsOf(g) as Poly[]) : []);

async function greensFor(m: MLMap, src: string): Promise<Poly[]> {
  if (src) {
    if (!filesOf.has(src)) {
      const fc = await fetch(dataUrl(src)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as GeoJSON.FeatureCollection | null;
      filesOf.set(src, (fc?.features ?? []).flatMap((f) => polysOf(f.geometry)));
    }
    return filesOf.get(src) ?? [];
  }
  const source = vectorSource(m);
  return source ? finestFeatures(m, source, 'park').flatMap((f) => polysOf(f.geometry)) : [];
}

export function dropGreenFireflies(m: MLMap) {
  if (m.getLayer(GREEN_FIREFLIES)) m.removeLayer(GREEN_FIREFLIES);
  layerOf.delete(m);
}

export async function setGreenFireflies(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).fireflies;
  if (!look.enabled || look.over !== 'green') { dropGreenFireflies(m); return; }
  const greens = await greensFor(m, look.src ?? '');
  const has = layerOf.get(m);
  const full = { ...look, color: look.color || '#d8f25a' };
  if (has) { has.setLook(full, [0, 0]); has.setGreens(greens); if (!m.getLayer(GREEN_FIREFLIES)) m.addLayer(has, before); return; }
  if (!greens.length || !m.getStyle()) return;
  const { FirefliesLayer } = await import('../three/fireflies-layer');
  if (layerOf.get(m)) return;
  const layer = new FirefliesLayer([], full, [0, 0], { id: GREEN_FIREFLIES, greens });
  m.addLayer(layer, before);
  layerOf.set(m, layer);
}
