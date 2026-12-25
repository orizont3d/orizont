// Below
// FLYOUT_BARE_Z the fly-out draws the background and the plain fills (land, water) alone, MapLibre's atmosphere off,
// so nothing made for a close view is stretched past the globe's limb. The same in Play and the export; everything
// comes back with the view.
import type { Map as MLMap } from 'maplibre-gl';

/** The zoom under which the fly-out keeps only the basemap's ground. */
export const FLYOUT_BARE_Z = 8;
/** Below FLYOUT_BARE_Z the fly-out
 *  keeps the background and the plain fills (land, water) only: the relief, the 3D layers, the lines, the labels, the
 *  rasters and any patterned fill are hidden, and MapLibre's atmosphere is off. */
export const BARE_TYPES: readonly string[] = ['custom', 'hillshade', 'fill-extrusion', 'color-relief', 'line', 'symbol', 'raster', 'circle', 'heatmap'];

/** To find what draws the fans round the globe in the export (`?flyout=`, in Play and the export; `--flyout=`
 *  of scripts/clips.mjs): `off` the bare look not applied at all (the map as the view has it); `fills` the plain fills
 *  hidden too; `bg` the background too (nothing of the map but the globe's shape); `nosky` MapLibre's sky left as the
 *  view has it (not SPACE_SKY). Several joined by commas. */
export type FlyOutTry = 'off' | 'fills' | 'bg' | 'nosky';
export const flyOutTries = (search: string): FlyOutTry[] => (new URLSearchParams(search).get('flyout') ?? '').split(',').filter((x): x is FlyOutTry => ['off', 'fills', 'bg', 'nosky'].includes(x));
const tries = typeof location !== 'undefined' ? flyOutTries(location.search) : [];
const skies = new WeakMap<MLMap, ReturnType<MLMap['getSky']>>();
/** The fly-out's sky below FLYOUT_BARE_Z: no fog, no atmosphere, and the space round the globe
 *  transparent, so the star sky of the start globe and the end card (NASA Deep Star Maps), drawn behind the map at the
 *  frame's own scale, shows through; the hand-over to the end card's globe then keeps the same stars. */
export const SPACE_SKY = { 'sky-color': 'rgba(2, 7, 12, 0)', 'horizon-color': 'rgba(2, 7, 12, 0)', 'fog-color': 'rgba(2, 7, 12, 0)', 'fog-ground-blend': 0, 'horizon-fog-blend': 0, 'sky-horizon-blend': 0, 'atmosphere-blend': 0 } as const;

type StyleLayer = { id: string; type: string; paint?: Record<string, unknown> };
/** The layers to hide at `zoom` (none at or above FLYOUT_BARE_Z, none with `off`); `also` the debug groups. */
/** A story may take the basemap's
 *  labels off from the fly-out's first frame (`clip.flyOutLabels: false`), not only below the bare zoom. */
let labelsOff = false;
export const setFlyOutLabels = (off: boolean) => { labelsOff = off; };
export function bareLayers(layers: StyleLayer[], zoom: number, also: FlyOutTry[] = []): string[] {
  // The cause was this filter, it left our own
  // label layers (the neighbourhood boxes are fx: / od: symbols) and the hillshade on; now every label but the country
  // border, and the hillshade, go from the fly-out's first frame.
  if (zoom >= FLYOUT_BARE_Z || also.includes('off')) return labelsOff && !also.includes('off') ? layers.filter((l) => (l.type === 'symbol' || l.type === 'hillshade') && !l.id.startsWith('fx:country-border')).map((l) => l.id) : [];
  const d25 = layers.some((l) => l.id === 'fx:d25-world');
  return layers.filter((l) => !l.id.startsWith('fx:country-border') && !/^fx:d25-(world|city)$/.test(l.id) && !(d25 && l.id === 'water')).filter((l) => BARE_TYPES.includes(l.type) || (l.type === 'fill' && (also.includes('fills') || l.paint?.['fill-pattern'] !== undefined)) || (l.type === 'background' && also.includes('bg'))).map((l) => l.id);
}

/** The fly-out takes the relief off (its terrain), but the layers drawn in three.js (roofs, facades, the scans) were
 *  built on that terrain's heights and stay up in the air; on a map marked here every `custom` layer hides from the
 *  fly-out's first frame. */
const grounded = new WeakMap<MLMap, boolean>();
export function setFlyOutGrounded(m: MLMap, on: boolean) { grounded.set(m, on); }
/** The layers hidden at any zoom on a grounded map: those drawn in three.js. */
export const groundedLayers = (layers: StyleLayer[]) => layers.filter((l) => l.type === 'custom').map((l) => l.id);

/** The fly-out's look at the map's zoom now; `hidden` remembers what it hid and how it was (restoreFlyOut). */
export function flyOutLook(m: MLMap, hidden: Map<string, string>) {
  const style = m.getStyle();
  if (!style) return;
  const low = m.getZoom() < FLYOUT_BARE_Z && !tries.includes('off') && !tries.includes('nosky');
  const hide = new Set([...bareLayers(style.layers as StyleLayer[], m.getZoom(), tries), ...(grounded.get(m) ? groundedLayers(style.layers as StyleLayer[]) : [])]);
  for (const id of hide) if (!hidden.has(id) && m.getLayer(id)) { hidden.set(id, (m.getLayoutProperty(id, 'visibility') as string | undefined) ?? 'visible'); m.setLayoutProperty(id, 'visibility', 'none'); }
  for (const [id, was] of [...hidden]) if (!hide.has(id)) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', was as 'visible' | 'none'); hidden.delete(id); }
  // Below the threshold the start globe's own sky: black, no fog, no atmosphere (MapLibre's fog on the globe draws
  // false bands); the view's own back above it.
  if (low && !skies.has(m)) { skies.set(m, m.getSky()); m.setSky(SPACE_SKY); spaceBlend.delete(m); }
  else if (!low && skies.has(m)) { m.setSky(skies.get(m) ?? {}); skies.delete(m); spaceBlend.delete(m); }
}

/** While the fly-out (or the
 *  opening) holds the space sky, a sky written by the clock or the light (map/atmosphere.ts applySky, the overcast
 *  flag) is kept for the moment the view takes it back, not set over the space sky. True when it was kept. */
export function deferSky(m: MLMap, sky: Parameters<MLMap['setSky']>[0]): boolean {
  if (!skies.has(m)) return false;
  skies.set(m, { ...(skies.get(m) ?? {}), ...(sky as object) } as ReturnType<MLMap['getSky']>);
  return true;
}

/** While the space sky is held, a thin atmosphere on the globe's limb
 *  (MapLibre's own `atmosphere-blend`; no fog, which draws false bands on the globe), set only when it changes. */
const spaceBlend = new WeakMap<MLMap, number>();
export function spaceAtmosphere(m: MLMap, blend: number) {
  if (!skies.has(m)) { spaceBlend.delete(m); return; }
  if (spaceBlend.get(m) === blend) return;
  spaceBlend.set(m, blend);
  m.setSky({ ...SPACE_SKY, 'atmosphere-blend': blend });
}

/** Every layer the fly-out hid, as it was. */
export function restoreFlyOut(m: MLMap, hidden: Map<string, string>) {
  spaceBlend.delete(m);
  if (skies.has(m)) { m.setSky(skies.get(m) ?? {}); skies.delete(m); }
  for (const [id, was] of hidden) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', was as 'visible' | 'none');
  hidden.clear();
}
