// The JSON sources of the modules with a `loader` (M4: the flights), loaded with the first such module: the index once,
// then the recorded day nearest the clock's date, as a GeoJSON source for the map's lines and as tracks for the trails.
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import type { Place } from '../core/types';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { getData } from '@orizont3d/data/get-data';
import { pickDay, runwayMiddle, tracksToGeoJSON } from '../core/flights';
import { jsonOf, trailsOf } from './json-stores';

/** The JSON sources of the modules with a `loader` (M4: the flights): the index, the days loaded, the day shown. */

/** Loads a module's JSON source for the clock's date: the index once, then the recorded day nearest the date, as a
 *  GeoJSON source for the map's lines and as tracks for the trails layer. Called when the module comes on and when the
 *  clock's date changes; a day already loaded is only switched to. */
export async function loadJsonSource(m: MLMap, place: Place, id: string, mod: OdModule, t?: string, generalAviation = true) {
  const src = place.sources[id];
  if (!src || src.kind !== 'json' || !mod.loader) return;
  const key = `${place.id}/${id}`;
  if (!jsonOf.has(m)) jsonOf.set(m, new Map());
  const store = jsonOf.get(m)!;
  let entry = store.get(key);
  if (!entry) { entry = { index: null, days: new Map() }; store.set(key, entry); }
  if (!entry.index) {
    entry.index = await getData(sourceUrl(src.url), { background: true }) as typeof entry.index;
    if (!entry.index) return;
  }
  const date = t?.slice(0, 10);
  const day = pickDay(entry.index.days, date);
  if (!day || entry.shown === day || entry.loading === day) return;
  let data = entry.days.get(day);
  if (!data) {
    entry.loading = day;
    const base = src.url.replace(/\/[^/]*$/, '');
    data = (await getData(sourceUrl(`${base}/${mod.loader.kind}/${day}.json`), { background: true }) as typeof data | null) ?? undefined;
    entry.loading = undefined;
    if (!data) return;
    entry.days.set(day, data);
  }
  if (!m.getStyle()) return;
  entry.shown = day;
  // Each line says whether it is a low track near the airport (the runway's middle), for fx.firefly.only.
  const fc = tracksToGeoJSON(data, generalAviation, runwayMiddle(place.airfield?.runway ?? entry.index.airport?.runway));
  const source = m.getSource(key) as { setData?: (d: FeatureCollection) => void } | undefined;
  if (source?.setData) source.setData(fc);
  trailsOf.get(m)?.setTracks(data.tracks);
}
