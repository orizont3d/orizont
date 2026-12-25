// The people on the map: one figure layer per map, loaded on demand; the standing figure for scale follows the story's
// focus (or the view's centre), the walker follows a ride (map/use-ride.ts pushes its frames here).
import { useEffect, type RefObject as Ref } from 'react';
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import type { FigureLook } from '../core/figure';
import type { FigureAt, FigureLayer } from '../three/figure-layer';
import { firstLabel } from './streets';
import { orderThree } from './three-layers';

const figuresOf = new WeakMap<MLMap, FigureLayer>();

/** The map's figure layer, added on first use (its code loads then). */
export async function figureLayer(m: MLMap, color: string): Promise<FigureLayer | null> {
  const has = figuresOf.get(m);
  if (has) return has;
  const { FigureLayer } = await import('../three/figure-layer');
  if (figuresOf.get(m) || !m.getStyle()) return figuresOf.get(m) ?? null;
  const layer = new FigureLayer(color);
  m.addLayer(layer, firstLabel(m));
  orderThree(m, firstLabel(m));
  figuresOf.set(m, layer);
  return layer;
}

/** A figure on the ground at lng / lat: the terrain's height there (0 without terrain). */
export function onGround(m: MLMap, lng: number, lat: number, heading: number, distance: number | null): FigureAt {
  return { lng, lat, alt: m.getTerrain() ? (m.queryTerrainElevation([lng, lat]) ?? 0) : 0, heading, distance };
}

/** Places (or hides) the figure of a slot, if the map has a figure layer. */
export function setFigure(m: MLMap, slot: string, at: FigureAt | null) {
  figuresOf.get(m)?.set(slot, at);
}

/** The standing figure for scale (fx.figure.enabled): at the story step's focus, else at the view's centre (moved
 *  when the camera settles), facing the camera. */
export function useScaleFigure(map: Ref<MLMap | null>, look: FigureLook, color: string, storyFx: FeatureCollection | undefined) {
  const focus = storyFx?.features.find((f) => f.properties?.kind === 'focus')?.geometry;
  const at = focus && focus.type === 'Point' ? (focus.coordinates as [number, number]) : null;
  const key = at ? at.join(',') : '';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!look.enabled) { setFigure(m, 'scale', null); return; }
    let gone = false;
    const place = () => {
      const c = at ?? [m.getCenter().lng, m.getCenter().lat];
      setFigure(m, 'scale', onGround(m, c[0], c[1], m.getBearing() + 180, null));
    };
    void figureLayer(m, color).then(() => { if (!gone) place(); });
    if (!at) m.on('moveend', place);
    return () => { gone = true; m.off('moveend', place); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look.enabled, color, key]);
}
