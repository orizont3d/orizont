// The map of what OpenStreetMap records about access stays OFF for every visitor until it is
// reviewed with organizations of people with disabilities. `?f=acces` (also in a list: `?f=acces,other`) turns it on for one
// session: the place gets the two sources (access-osm, access-osm-areas) and the proposed story is offered. Without the flag,
// nothing changes: no source in the catalog, no story, no request for the files.
import type { Place } from './types';

export const ACCESS_FLAG = 'acces';
export const ACCESS_PLACE = 'cluj-napoca';
export const ACCESS_STORY = '00-acces-inregistrat-cluj';

/** True when the query string carries `f=acces` (alone, repeated or in a comma list). */
export function accessOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(ACCESS_FLAG);
}

/** The place with the two access sources added (only Cluj-Napoca has the data); any other place, or the flag off, unchanged. */
export function withAccessSources(place: Place, on: boolean): Place {
  if (!on || place.id !== ACCESS_PLACE || place.sources['access-osm']) return place;
  const src = (file: string) => ({ kind: 'geojson', url: `data/${ACCESS_PLACE}/${file}`, credit: 'osm' });
  return { ...place, sources: { ...place.sources, 'access-osm': src('access-osm.geojson'), 'access-osm-areas': src('access-osm-areas.geojson') } as Place['sources'] };
}
