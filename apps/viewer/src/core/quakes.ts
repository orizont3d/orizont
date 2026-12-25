// Earthquakes for the time machine on the globe: the USGS catalogue (public domain, CORS open). Now = the
// live feed of the past day; a past moment = the 30 days before it, the strongest first. Pure URL and shaping, tested.
export const LIVE_FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
const QUERY = 'https://earthquake.usgs.gov/fdsnws/event/1/query';

/** The catalogue request for a moment (null = live). */
export function quakeUrl(when: Date | null, days = 30, minMagnitude = 4.5): string {
  if (!when) return LIVE_FEED;
  const end = new Date(when.getTime() + 60 * 60 * 1000);
  const start = new Date(when.getTime() - days * 86400000);
  const iso = (d: Date) => d.toISOString().slice(0, 19);
  return `${QUERY}?format=geojson&starttime=${iso(start)}&endtime=${iso(end)}&minmagnitude=${minMagnitude}&orderby=magnitude&limit=400`;
}

export interface Quake { id: string; mag: number; depth: number; place: string; time: number; lng: number; lat: number; daysBefore: number }

type Raw = { id: string; properties: { mag: number | null; place: string | null; time: number }; geometry: { coordinates: number[] } };

/** The catalogue's features as quakes, the strongest first; `daysBefore` counts back from the moment (0 = at it). */
export function toQuakes(features: Raw[], when: Date | null): Quake[] {
  const ref = (when ?? new Date()).getTime();
  return features
    .filter((f) => typeof f.properties.mag === 'number' && f.geometry?.coordinates?.length >= 2)
    .map((f) => ({
      id: f.id, mag: f.properties.mag as number, depth: f.geometry.coordinates[2] ?? 0, place: f.properties.place ?? '',
      time: f.properties.time, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      daysBefore: Math.max(0, (ref - f.properties.time) / 86400000),
    }))
    .sort((a, b) => b.mag - a.mag);
}

/** Moments worth a look: a few that mattered here and one far away (UTC). */
export const MOMENTS: { id: string; when: string; label: { ro: string; en: string } }[] = [
  { id: 'vrancea-1940', when: '1940-11-10T01:39', label: { ro: 'Cutremurul din Vrancea, 10 noiembrie 1940', en: 'The Vrancea earthquake, 10 November 1940' } },
  { id: 'vrancea-1977', when: '1977-03-04T19:22', label: { ro: 'Cutremurul din Vrancea, 4 martie 1977', en: 'The Vrancea earthquake, 4 March 1977' } },
  { id: 'luna-1969', when: '1969-07-20T20:17', label: { ro: 'Primii oameni pe Lună, 20 iulie 1969', en: 'The first people on the Moon, 20 July 1969' } },
  { id: 'eclipsa-1999', when: '1999-08-11T11:03', label: { ro: 'Eclipsa totală peste România, 11 august 1999', en: 'The total eclipse over Romania, 11 August 1999' } },
  { id: 'tohoku-2011', when: '2011-03-11T05:47', label: { ro: 'Cutremurul din Japonia, 11 martie 2011', en: 'The Japan earthquake, 11 March 2011' } },
  { id: 'conjunctia-2020', when: '2020-12-21T16:00', label: { ro: 'Jupiter și Saturn împreună, 21 decembrie 2020', en: 'Jupiter and Saturn together, 21 December 2020' } },
];
