// G7, wind (GLOBAL-VIEW F3): Open-Meteo's current 10 m wind on a sparse world grid, read by the browser (CORS open, no
// key). Tier B: the free API is for NON-COMMERCIAL use (https://open-meteo.com/en/terms), so the commercial profile never
// gets this layer (liveSourcesFor) and the public one labels it. The values are a weather MODEL's output at the grid
// points, not a measurement: kind 'estimated'. It knows no past moment: a past `at` answers null, never today's wind.
import type { GlobeView, LiveSource, ReadDeps } from './live-source';

export interface WindPoint { lat: number; lng: number; speed: number; dir: number }

/** The grid: 5 latitudes x 6 longitudes = 30 points, one request. */
export const WIND_LATS = [-60, -30, 0, 30, 60];
export const WIND_LNGS = [-150, -90, -30, 30, 90, 150];
export const WIND_GRID: [number, number][] = WIND_LATS.flatMap((la) => WIND_LNGS.map((lo) => [la, lo] as [number, number]));

export const windUrl = (): string =>
  `https://api.open-meteo.com/v1/forecast?latitude=${WIND_GRID.map((g) => g[0]).join(',')}&longitude=${WIND_GRID.map((g) => g[1]).join(',')}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms`;

type Raw = { latitude?: number; longitude?: number; current?: { wind_speed_10m?: number | null; wind_direction_10m?: number | null } };

/** The answer as points; a point without both numbers is left out (null over wrong). The grid point, not the snapped coordinate the service reports. */
export function toWind(raw: unknown): WindPoint[] {
  const list = (Array.isArray(raw) ? raw : [raw]) as Raw[];
  const out: WindPoint[] = [];
  list.forEach((r, i) => {
    const g = WIND_GRID[i];
    const sp = r?.current?.wind_speed_10m, dir = r?.current?.wind_direction_10m;
    if (g && typeof sp === 'number' && typeof dir === 'number' && Number.isFinite(sp) && Number.isFinite(dir)) out.push({ lat: g[0], lng: g[1], speed: sp, dir });
  });
  return out;
}

/** A short line from each point toward where the wind BLOWS (the direction is where it comes from), longer the stronger. Pure. */
export function windSegments(pts: WindPoint[]): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: pts.map((p) => {
    const len = Math.min(14, 2 + p.speed * 0.9);
    const to = ((p.dir + 180) % 360) * Math.PI / 180;
    const lat2 = Math.max(-85, Math.min(85, p.lat + len * Math.cos(to)));
    const lng2 = p.lng + (len * Math.sin(to)) / Math.max(0.2, Math.cos(p.lat * Math.PI / 180));
    return { type: 'Feature' as const, properties: { speed: p.speed, dir: p.dir },
      geometry: { type: 'LineString' as const, coordinates: [[p.lng, p.lat], [lng2, lat2]] } };
  }) };
}

export const OPEN_METEO_URL = 'https://open-meteo.com/';
export const OPEN_METEO_ATTRIBUTION = `<a href="${OPEN_METEO_URL}" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (CC BY 4.0, non-commercial use, wind model output)`;

type Fetch = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
export function windSource(deps: ReadDeps & { fetch?: Fetch } = {}): LiveSource<WindPoint> {
  return {
    id: 'wind', kind: 'estimated', tier: 'B', delivery: 'pull', access: 'direct', refreshSeconds: 1800,
    // The licence asks for a link to https://open-meteo.com/ next to the data, worded "Weather data by Open-Meteo.com"
    // (https://open-meteo.com/en/licence); the map's attribution takes HTML, so it is that link, then what the line
    // used to say.
    credit: { text: 'Weather data by Open-Meteo.com (wind model, non-commercial use)', licence: 'Open-Meteo free API, non-commercial use; data CC BY 4.0', url: OPEN_METEO_URL, attribution: OPEN_METEO_ATTRIBUTION },
    async read(_view: GlobeView, at: Date | null) {
      if (at) return null; // no past: never today's wind in place of a past moment
      try {
        const get = deps.fetch ?? ((u: string) => fetch(u) as unknown as ReturnType<Fetch>);
        const r = await get(windUrl());
        if (!r.ok) return null;
        const items = toWind(await r.json());
        return items.length ? { readAt: (deps.now ?? (() => new Date()))(), items, source: 'wind' } : null;
      } catch { return null; }
    },
  };
}
