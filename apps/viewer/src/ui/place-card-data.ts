// The place card's data: the place's own files and tiles read around the point, and the free-knowledge answers
// (Wikipedia, Wikidata, Commons) fetched from the viewer's browser with a cache and a time limit, never on the map's
// path. A failed request is not kept (the next point asks again) and reads as "no data" on the card.
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { Feature } from 'geojson';
import { dataUrl } from '@orizont3d/data/data';
import type { Lang } from '../core/types';
import { commonsUrl, entityUrl, geosearchUrl, readCommons, readEntity, readGeosearch, readSummary, summaryUrl, usablePicture, type Item, type Picture, type Summary } from '../core/wiki';
import type { Pt } from '../core/place-card';

const json = new Map<string, Promise<unknown>>();
/** A JSON answer, cached; null on a failure or after `ms` (and then forgotten, so it is asked again later). */
export function getJson(url: string, ms = 8000): Promise<unknown> {
  if (!json.has(url)) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    // A missing file is said, never swallowed; the dev server answers one with the app's page (200, text/html)
    const p = fetch(url, { signal: ctl.signal }).then((r) => {
      if (!r.ok || (r.headers.get('content-type') ?? '').startsWith('text/html')) { console.error(`data unavailable: ${url} (${r.status})`); return null; }
      return r.json();
    }).catch((e: unknown) => { console.error(`data unavailable: ${url}`, e); return null; }).finally(() => clearTimeout(timer));
    json.set(url, p);
    void p.then((v) => { if (v === null && json.get(url) === p) json.delete(url); });
  }
  return json.get(url)!;
}

/** A place file (geojson / json) by its place.json url. */
export const placeFile = (url: string) => getJson(dataUrl(url));

const archives = new Map<string, PMTiles>();
const tileOf = (lng: number, lat: number, z: number): [number, number] => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

/** The features of one layer of a PMTiles archive around a point (every tile within `radius` metres), at the archive's
 *  finest zoom up to 14; [] when the archive or the layer is missing. */
export async function featuresAround(url: string, layer: string, p: Pt, radius: number): Promise<Feature[]> {
  try {
    const full = dataUrl(url);
    if (!archives.has(full)) archives.set(full, new PMTiles(full));
    const pm = archives.get(full)!;
    const h = await pm.getHeader();
    const z = Math.min(14, h.maxZoom);
    const dLat = radius / 111320, dLng = radius / (111320 * Math.cos((p[1] * Math.PI) / 180));
    const [x0, y0] = tileOf(p[0] - dLng, p[1] + dLat, z), [x1, y1] = tileOf(p[0] + dLng, p[1] - dLat, z);
    const out: Feature[] = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const t = await pm.getZxy(z, x, y);
      if (!t?.data) continue;
      const l = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers[layer];
      if (!l) continue;
      for (let i = 0; i < l.length; i++) out.push(l.feature(i).toGeoJSON(x, y, z) as Feature);
    }
    return out;
  } catch {
    return [];
  }
}

export interface Wiki { status: 'ok' | 'none' | 'failed'; summary?: Summary; item?: Item | null; picture?: Picture | null; other?: boolean }
/** The nearest Wikipedia article within 250 m in the card's language, else in the other one (said so), with its
 *  Wikidata item and its Commons picture. 'failed' when Wikipedia did not answer (offline), 'none' when nothing is near. */
export async function wikiAround(p: Pt, lang: Lang): Promise<Wiki> {
  let failed = false;
  for (const l of [lang, lang === 'ro' ? 'en' : 'ro'] as Lang[]) {
    const g = await getJson(geosearchUrl(l, p[0], p[1]));
    if (g === null) { failed = true; continue; }
    const near = readGeosearch(g);
    if (!near) continue;
    const summary = readSummary(await getJson(summaryUrl(l, near.title)));
    if (!summary) continue;
    const [item, picture] = await Promise.all([
      summary.qid ? getJson(entityUrl(summary.qid)).then((j) => readEntity(j, summary.qid!, lang)) : Promise.resolve(null),
      summary.file ? getJson(commonsUrl(summary.file)).then(readCommons).then(usablePicture) : Promise.resolve(null),
    ]);
    return { status: 'ok', summary, item, picture, other: l !== lang };
  }
  return { status: failed ? 'failed' : 'none' };
}
