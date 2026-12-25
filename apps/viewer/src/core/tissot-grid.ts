// The indicatrices as a discreet grid over a web map (fx.tissot): at every node the same small ground circle twice,
// as Web Mercator draws it (the outer ring; the web map inflates it by itself) and as the equal-area projection keeps
// it (the inner ring, at the map's stated scale). The rings' areas differ by the areal scale factor, which the
// labels on the middle pair give in figures; every figure comes from core/tissot.ts, none is typed.
import { GRS80, curvatureRadii, groundEllipse, indicatrix, laeaEurope, webMercator } from './tissot';
import type { Lang } from './types';

export interface TissotOptions {
  /** The middle node, [lon, lat]: the place's own center. */
  center: [number, number];
  /** The ground circle's radius and the distance between nodes, in kilometers. */
  radiusKm: number; spacingKm: number;
  /** Nodes each way from the middle one. */
  reach: number;
  /** The second latitude named on the map. */
  compare?: { name: string; lat: number } | null;
  lang: Lang;
}

/** The figures on the labels, unrounded: the areal scale factors where the map stands and at the compared latitude. */
export function tissotFigures(center: [number, number], compareLat?: number) {
  return { web: indicatrix(webMercator, center[0], center[1]).areaFactor, equal: indicatrix(laeaEurope, center[0], center[1]).areaFactor,
    compare: compareLat == null ? null : indicatrix(webMercator, center[0], compareLat).areaFactor };
}

const two = (v: number, lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const WORDS = { equal: { en: 'equal-area', ro: 'echivalentă' } };

/** The labels' texts: the projection and its factor, formatted for the language. */
export function tissotLabels(center: [number, number], compare: TissotOptions['compare'], lang: Lang) {
  const f = tissotFigures(center, compare?.lat);
  return { web: `Web Mercator ×${two(f.web, lang)}`, equal: `${WORDS.equal[lang]}\n×${two(f.equal, lang)}`,
    compare: compare && f.compare != null ? `${compare.name} (${two(Math.abs(compare.lat), lang)}° ${compare.lat < 0 ? 'S' : 'N'}) ×${two(f.compare, lang)}` : null };
}

type Feature = { type: 'Feature'; properties: Record<string, string | number | boolean>; geometry: { type: 'LineString' | 'Polygon' | 'Point'; coordinates: unknown } };

export function tissotGrid(o: TissotOptions): { type: 'FeatureCollection'; features: Feature[] } {
  const [lon0, lat0] = o.center, { m, n } = curvatureRadii(GRS80, lat0), deg = 180 / Math.PI, r = o.radiusKm * 1000;
  const dLat = ((o.spacingKm * 1000) / m) * deg, dLon = ((o.spacingKm * 1000) / (n * Math.cos(lat0 / deg))) * deg;
  const features: Feature[] = [];
  for (let j = -o.reach; j <= o.reach; j++) for (let i = -o.reach; i <= o.reach; i++) {
    const lon = lon0 + i * dLon, lat = lat0 + j * dLat, here = i === 0 && j === 0;
    const web = indicatrix(webMercator, lon, lat), eq = indicatrix(laeaEurope, lon, lat), screen = Math.sqrt(web.areaFactor);
    features.push({ type: 'Feature', properties: { ring: 'web', here, s: web.areaFactor },
      geometry: { type: 'LineString', coordinates: groundEllipse(GRS80, lon, lat, (r * web.a) / screen, (r * web.b) / screen, web.groundAzimuthDeg) } });
    features.push({ type: 'Feature', properties: { ring: 'equal', here, s: eq.areaFactor },
      geometry: { type: 'Polygon', coordinates: [groundEllipse(GRS80, lon, lat, (r * eq.a) / screen, (r * eq.b) / screen, eq.groundAzimuthDeg)] } });
  }
  const t = tissotLabels(o.center, o.compare, o.lang), up = (r / m) * deg;
  features.push({ type: 'Feature', properties: { label: 'web', t: t.web }, geometry: { type: 'Point', coordinates: [lon0, lat0 + up] } });
  features.push({ type: 'Feature', properties: { label: 'equal', t: t.equal }, geometry: { type: 'Point', coordinates: [lon0, lat0] } });
  if (t.compare) features.push({ type: 'Feature', properties: { label: 'compare', t: t.compare }, geometry: { type: 'Point', coordinates: [lon0, lat0 - up] } });
  return { type: 'FeatureCollection', features };
}

/** The format rules' floor for a label on the map: 16 px at 1080 px on the frame's short side, in every format. */
export const TISSOT_LABEL_FLOOR = 16;
/** The labels' size for a frame of `w` x `h` px: the floor scaled with the frame, never under 16 px. */
export const tissotLabelPx = (w: number, h: number) => Math.max(TISSOT_LABEL_FLOOR, Math.ceil((TISSOT_LABEL_FLOOR * Math.min(w, h)) / 1080));

/** The labeled middle pair's box on the screen, in px, at a zoom (512 px tiles): the outer ring with the label above
 *  and the one below it; a label's width estimated at 0.62 em a character. What the layout has to keep free. */
export function tissotClusterPx(o: Pick<TissotOptions, 'center' | 'radiusKm' | 'compare' | 'lang'>, zoom: number, labelPx: number) {
  const ring = (o.radiusKm * 1000 * Math.sqrt(tissotFigures(o.center).web)) / (40075016.686 / (512 * 2 ** zoom));
  const t = tissotLabels(o.center, o.compare, o.lang), rows = [t.web, ...(t.compare ? [t.compare] : [])];
  const text = Math.max(...rows.map((x) => x.length)) * 0.62 * labelPx, row = (0.5 + 1.15) * labelPx;
  return { ring, w: Math.max(2 * ring, text), h: 2 * ring + row * (t.compare ? 2 : 1), above: ring + row, below: ring + (t.compare ? row : 0) };
}
