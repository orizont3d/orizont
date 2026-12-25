// Draws the smell isochrones (core/smell-rings.ts) while the smell module is on: the place's smell sources,
// rings around each by its intensity, stretched downwind by the hour's real wind (the place's weather snapshot), the
// flowers only in their months; scenario, historic and illustrative rings dashed. Loaded on demand (not in the entry).
import type { Map as MLMap } from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import { dataUrl } from '@orizont3d/data/data';
import { PROFILE } from '../core/profile';
import { FAMILY_COLOUR, smellRings, type Source } from '../core/smell-rings';
import type { Place, Theme } from '../core/types';
import { putGeoJson } from './geojson-source';
import { wind10Now } from './three-layers';
import { newRequest } from './latest-request';

const SRC = 'fx:smell-rings';
const cache = new Map<string, Promise<Source[]>>();

function sourcesOf(place: Place): Promise<Source[]> {
  const url = place.sources.smells?.url;
  if (!url) return Promise.resolve([]);
  if (!cache.has(url)) {
    cache.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).then((fc: FeatureCollection | null) => (fc?.features ?? [])
      .filter((f) => f.geometry.type === 'Point')
      .map((f) => { const p = f.properties as Record<string, unknown>; const [lng, lat] = (f.geometry as Point).coordinates; return { lng, lat, family: p.family, intensity: Number(p.intensity), how: String(p.how), months: p.months as number[] | undefined, tier: p.tier as string | undefined, profile: p.profile as string | undefined } as Source; }))
      .catch(() => []));
  }
  return cache.get(url)!;
}

/** The
 *  module `miros-flori` draws only the flowering trees a person recorded; the rings follow the same restriction, kept
 *  here between the clock's ticks (style-layers.ts calls again without knowing the module). */
const onlyRecorded = new WeakMap<MLMap, boolean>();
const drawnOf = new WeakMap<MLMap, string>();
export const recordedFlower = (s: Source) => s.family === 'flowers' && s.how === 'observed';

/** On while the module `miros` (or `miros-flori`, with `recorded`) is on: the rings for the clock's hour. */
export async function setSmellRings(m: MLMap, place: Place, theme: Theme, on: boolean, t?: string, recorded?: boolean) {
  // A call still waiting for the sources when a newer one comes (an off, the clock's next tick) draws nothing.
  const latestCall = newRequest(m, 'smell-rings');
  if (recorded !== undefined) onlyRecorded.set(m, recorded);
  if (!on) {
    drawnOf.delete(m);
    for (const id of [`${SRC}-line`, `${SRC}-fill`]) if (m.getLayer(id)) m.removeLayer(id);
    if (m.getSource(SRC)) m.removeSource(SRC);
    return;
  }
  const all = await sourcesOf(place);
  if (!latestCall() || !m.getStyle()) return;
  const sources = onlyRecorded.get(m) ? all.filter(recordedFlower) : all;
  const month = t ? Number(t.slice(5, 7)) : new Date().getMonth() + 1;
  // Every clock tick set the
  // rings' data again (the hour's wind), and with the terrain on each setData redraws the draped map: the paper dipped for two or
  // three frames every tick. The recorded flowers' rings are a drawing (said so in the key): one set a month, not one an hour.
  const drawnKey = `${place.id}|${month}`;
  if (onlyRecorded.get(m) && drawnOf.get(m) === drawnKey && m.getSource(SRC) && m.getLayer(`${SRC}-fill`)) return;
  drawnOf.set(m, onlyRecorded.get(m) ? drawnKey : '');
  putGeoJson(m, SRC, smellRings(sources, wind10Now(place, t), month, PROFILE));
  const colour = ['match', ['get', 'family'], ...Object.entries(FAMILY_COLOUR).flat(), '#8a8f98'];
  const dark = theme.mode === 'dark';
  const before = m.getLayer('od:miros') ? 'od:miros' : m.getLayer('od:miros-flori') ? 'od:miros-flori' : undefined;
  if (!m.getLayer(`${SRC}-fill`)) {
    // The inner rings denser: the smell is strongest at the source.
    m.addLayer({ id: `${SRC}-fill`, type: 'fill', source: SRC, paint: { 'fill-color': colour as never, 'fill-opacity': ['*', dark ? 0.07 : 0.05, ['-', ['+', ['get', 'n'], 1], ['get', 'k']]] as never } }, before);
    m.addLayer({ id: `${SRC}-line`, type: 'line', source: SRC, paint: {
      'line-color': colour as never, 'line-width': dark ? 1.6 : 1.2, 'line-opacity': dark ? 0.9 : 0.75,
      // On the night theme the rings glow (Pamplona 2014): a soft blur.
      'line-blur': dark ? 1.2 : 0,
      'line-dasharray': ['case', ['==', ['get', 'how'], 'scenario'], ['literal', [3, 2]], ['==', ['get', 'how'], 'historic'], ['literal', [1, 2]], ['==', ['get', 'how'], 'illustrative'], ['literal', [2, 2]], ['literal', [1, 0]]] as never,
    } }, before);
  }
}
