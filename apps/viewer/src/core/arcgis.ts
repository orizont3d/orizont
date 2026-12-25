// Reading a layer published in ArcGIS (Online, Enterprise or any public REST service) live, in the browser: the
// FeatureServer / MapServer layer's /query for the place's box, in WGS 84, as GeoJSON, page after page until the
// service says nothing is left. Kept for the session (one read per layer and box); a slow or failing service gives
// nothing and says so, never an older answer without its time (core/live-status.ts). The flood zones' codes become
// plain words (the 1% annual chance zone is the "100-year" one, 0.2% the "500-year" one).
import type { Feature, FeatureCollection, Geometry } from 'geojson';

export interface ArcgisQuery { where?: string; outFields?: string[]; offset?: number; pageSize?: number; order?: string }

/** The /query URL for one page of the features crossing a box (west, south, east, north in degrees). */
export function arcgisQueryUrl(layerUrl: string, bbox: [number, number, number, number], q: ArcgisQuery = {}): string {
  const p = new URLSearchParams({
    where: q.where ?? '1=1',
    geometry: bbox.join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: (q.outFields ?? ['*']).join(','),
    returnGeometry: 'true',
    outSR: '4326',
    geometryPrecision: '6',
    orderByFields: q.order ?? 'OBJECTID',
    resultOffset: String(q.offset ?? 0),
    resultRecordCount: String(q.pageSize ?? 500),
    f: 'geojson',
  });
  return `${layerUrl.replace(/\/+$/, '')}/query?${p}`;
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const cache = new Map<string, Promise<FeatureCollection>>();

/** Every feature of the layer in the box, paged; rejects on a failing, erroring or silent (timeout) service. */
export function readArcgis(layerUrl: string, bbox: [number, number, number, number], q: ArcgisQuery = {}, opts: { fetch?: Fetch; timeoutMs?: number; maxPages?: number } = {}): Promise<FeatureCollection> {
  const key = `${layerUrl}|${bbox.join(',')}|${q.where ?? ''}|${(q.outFields ?? []).join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const get = opts.fetch ?? (fetch as unknown as Fetch);
  const pageSize = q.pageSize ?? 500, maxPages = opts.maxPages ?? 20, timeoutMs = opts.timeoutMs ?? 20000;
  const run = (async () => {
    const features: Feature[] = [];
    for (let page = 0; page < maxPages; page++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      let body: { type?: string; features?: Feature[]; properties?: { exceededTransferLimit?: boolean }; exceededTransferLimit?: boolean; error?: { message?: string } };
      try {
        const r = await get(arcgisQueryUrl(layerUrl, bbox, { ...q, offset: page * pageSize, pageSize }), { signal: ctl.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        body = await r.json() as typeof body;
      } finally { clearTimeout(timer); }
      // ArcGIS answers an error with HTTP 200 and an `error` object.
      if (body.error) throw new Error(body.error.message ?? 'service error');
      const got = body.features ?? [];
      features.push(...got);
      const more = body.properties?.exceededTransferLimit ?? body.exceededTransferLimit ?? false;
      if (!more || !got.length) break;
    }
    return { type: 'FeatureCollection', features } as FeatureCollection;
  })();
  cache.set(key, run);
  run.catch(() => cache.delete(key));
  return run;
}

export type FloodClass = 'coastal' | 'pct1' | 'pct02' | 'levee';
export const FLOOD_LABEL: Record<'ro' | 'en', Record<FloodClass, string>> = {
  ro: { coastal: 'zonă de coastă cu valuri (1% pe an, "de 100 de ani")', pct1: '1% șansă pe an: zona "de 100 de ani"', pct02: '0,2% șansă pe an: zona "de 500 de ani"', levee: 'risc redus de un dig (dar nu zero)' },
  en: { coastal: 'coastal zone with waves (1% a year, "100-year")', pct1: '1% annual chance: the "100-year" zone', pct02: '0.2% annual chance: the "500-year" zone', levee: 'risk reduced by a levee (not zero)' },
};

/** FEMA's zone code and subtype in plain words: V / VE coastal, A* the 1% zone, X with the 0.2% subtype the 500-year
 *  zone, X behind a levee; anything else (minimal hazard, not studied) is left out (null). */
export function floodClass(zone: unknown, subtype: unknown): FloodClass | null {
  const z = String(zone ?? '').toUpperCase().trim(), s = String(subtype ?? '').toUpperCase();
  if (z === 'V' || z === 'VE') return 'coastal';
  if (/^A/.test(z)) return 'pct1';
  if (z === 'X' && s.includes('0.2 PCT')) return 'pct02';
  if (z === 'X' && s.includes('LEVEE')) return 'levee';
  return null;
}

const R = 6371008.8;
/** The area of a polygon or multipolygon in m2 (spherical, rings in degrees; holes subtract). */
export function areaM2(g: Geometry): number {
  const ring = (c: number[][]) => {
    let a = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1] = c[i], [x2, y2] = c[i + 1];
      a += ((x2 - x1) * Math.PI / 180) * (2 + Math.sin(y1 * Math.PI / 180) + Math.sin(y2 * Math.PI / 180));
    }
    return Math.abs(a * R * R / 2);
  };
  const poly = (p: number[][][]) => p.reduce((s, r, i) => s + (i === 0 ? ring(r) : -ring(r)), 0);
  if (g.type === 'Polygon') return poly(g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.reduce((s, p) => s + poly(p), 0);
  return 0;
}

/** The service's flood features as the map's: class, code, base flood elevation (FEMA's -9999 = none) and area. */
export function floodFeatures(fc: FeatureCollection): FeatureCollection {
  const out: Feature[] = [];
  fc.features.forEach((f, i) => {
    const p = (f.properties ?? {}) as Record<string, unknown>;
    const cls = floodClass(p.FLD_ZONE, p.ZONE_SUBTY);
    if (!cls || !f.geometry) return;
    const bfe = typeof p.STATIC_BFE === 'number' && p.STATIC_BFE > -9000 ? p.STATIC_BFE : null;
    out.push({ type: 'Feature', geometry: f.geometry, properties: { id: String(p.OBJECTID ?? p.FLD_AR_ID ?? i), cls, code: String(p.FLD_ZONE), bfe_ft: bfe, area_m2: Math.round(areaM2(f.geometry)) } });
  });
  return { type: 'FeatureCollection', features: out };
}

/** How each live ArcGIS source of a place is read and shaped for the map, by its source id; unknown = as served. */
export const ARCGIS_READERS: Record<string, { outFields: string[]; shape: (fc: FeatureCollection) => FeatureCollection }> = {
  'flood-zones': { outFields: ['OBJECTID', 'FLD_AR_ID', 'FLD_ZONE', 'ZONE_SUBTY', 'STATIC_BFE'], shape: floodFeatures },
};
