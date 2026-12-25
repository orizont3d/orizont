// The paving as OSM records it is behind `?m=pavaj` (the module id in the link, as for any module): the source is
// added to the place ONLY then, so a visitor without it requests no file and sees no change. Only Cluj-Napoca has the
// data.
import type { Place } from './types';

export const PAVAJ_ID = 'pavaj';
export const PAVAJ_PLACE = 'cluj-napoca';

/** True when the query string's `m` list carries `pavaj`. */
export function pavajOn(search: string): boolean {
  return new URLSearchParams(search).getAll('m').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(PAVAJ_ID);
}

export function withPavajSource(place: Place, on: boolean): Place {
  if (!on || place.id !== PAVAJ_PLACE || place.sources[PAVAJ_ID]) return place;
  return { ...place, sources: { ...place.sources, [PAVAJ_ID]: { kind: 'geojson', url: `data/${PAVAJ_PLACE}/pavaj.geojson`, credit: 'osm' } } as Place['sources'] };
}
