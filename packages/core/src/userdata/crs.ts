// What a file says about its coordinates, read in the browser. A file in WGS 84 longitude / latitude (EPSG:4326, or
// ETRS89 EPSG:4258, the same to well under a metre) opens as it is; any other system is refused with a sentence that
// says how to save the file, never moved by a guess ("null over wrong").
import type { Position } from './types';

export const LONLAT: Record<number, string> = { 4326: 'WGS 84', 4258: 'ETRS89 (lon / lat)' };

/** The EPSG code a text names (an EPSG code, "EPSG:3844", an OGC URN) or null. */
export function epsgFromText(s: string): number | null {
  const t = s.trim();
  if (/^\d{4,6}$/.test(t)) return Number(t);
  let m = /EPSG(?:::|:)(\d{4,6})$/i.exec(t) ?? /epsg\/\d+(?:\.\d+)*\/(\d{4,6})$/i.exec(t);
  if (m) return Number(m[1]);
  if (/CRS84$/i.test(t)) return 4326;
  m = /AUTHORITY\["EPSG","(\d{4,6})"\]\s*(?:\]\s*)?$/i.exec(t);
  return m ? Number(m[1]) : null;
}

/** The EPSG code a .prj (ESRI WKT) names, from its AUTHORITY or from the names the Romanian offices write. */
export function epsgFromPrj(wkt: string): number | null {
  const w = wkt.replace(/\s+/g, ' ');
  const top = /^(?:PROJCS|GEOGCS|PROJCRS|GEOGCRS)\["[^"]*"/.exec(w.trim());
  if (!top) return null;
  const auth = /AUTHORITY\["EPSG","(\d{4,6})"\]\s*\]\s*$/i.exec(w) ?? /ID\["EPSG",(\d{4,6})\]\s*\]\s*$/i.exec(w);
  if (auth) return Number(auth[1]);
  if (/Stereo[_ ]?(?:1970|70)|Pulkovo_1942_Adj_1958_Stereo/i.test(w)) return /Dealul_Piscului/i.test(w) ? 31700 : 3844;
  const utm = /UTM_Zone_(34|35)N/i.exec(w);
  if (utm) return (/ETRS/i.test(w) ? 25800 : 32600) + Number(utm[1]);
  if (/Web_Mercator|Pseudo[-_ ]Mercator|Popular_Visualisation/i.test(w)) return 3857;
  if (/^GEOGCS\["GCS_WGS_1984"|^GEOGCS\["WGS 84"/i.test(w.trim()) && !/PROJCS/.test(w)) return 4326;
  return null;
}

export type Transform = (x: number, y: number) => Position;
/** Longitude / latitude as they are, null for anything else (the caller refuses it). */
export const lonLatOnly = (epsg: number): Transform | null => (epsg in LONLAT ? (x, y) => [x, y] : null);

export const inWorld = (lon: number, lat: number) => lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
/** Romania with a margin: the sanity box for Stereo 70 (a wrong axis order lands far outside it). */
export const inRomaniaBox = (lon: number, lat: number) => lon >= 19.5 && lon <= 30 && lat >= 43 && lat <= 49;
