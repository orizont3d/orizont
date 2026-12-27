// The live layers on the start globe, the data side (pure, no three.js; globe-start/live-overlay.ts draws them). The
// approved look of the start globe stays; the layers are drawn on it, with the shapes and colours of the map's
// layers: quakes as rings sized by magnitude, satellites as dots (the ISS larger, white), fires as discs sized by
// power, air quality as squares, ships as diamonds, aircraft as arrows along their track, wind as lines toward where
// it blows, night lights and the daily imagery as images over the Earth (NASA GIBS, one equirectangular picture per
// layer from its EPSG:4326 WMS, asked once and kept). A layer's credit is in the globe's credit line only while it
// is drawn.
import type { GlobeLayerId } from '@orizont3d/viewer/core/global-layers';
import type { GlobalDraw } from '@orizont3d/viewer/map/global-layers-map';
import type { Quake } from '@orizont3d/viewer/core/quakes';
import { DAILY_IMAGERY_LAYER } from '@orizont3d/viewer/core/daily-imagery';
import { lodAircraft, lodFires, lodShips } from '@orizont3d/viewer/core/live-feeds';
import { liveSource } from '@orizont3d/viewer/core/live-source';
import type { LiveId } from '@orizont3d/viewer/core/live-status';
import { GLOBE_LOOK } from '@orizont3d/viewer/ui/globe-skin';
import type { Lang } from '@orizont3d/viewer/core/types';

/** What the start globe draws: the global view's layers and data (ui/use-global-layers.ts `draw`) and the quakes. */
export interface LiveGlobe { draw: GlobalDraw; quakes: Quake[] }

/** The shapes of the points (the map's: a disc, a quake's ring, air's square, a ship's diamond, an aircraft's arrow). */
export const SHAPE = { disc: 0, ring: 1, square: 2, diamond: 3, arrow: 4 } as const;
export interface GlobePoint { layer: GlobeLayerId; lat: number; lng: number; /** px, the diameter */ size: number; color: string; shape: number; /** degrees from north, clockwise */ angle: number; alpha: number }

/** Radii above the Earth (1): the images, then the lines and the points over them. */
export const RADIUS = { imagery: 1.002, lights: 1.003, wind: 1.006, points: 1.008 } as const;

/** A point on the sphere of radius `r`, as the globe places its cities (utils/coordinates.ts latLngToVector3). */
export function onSphere(lat: number, lng: number, r: number): [number, number, number] {
  const phi = ((90 - lat) * Math.PI) / 180, theta = ((lng + 180) * Math.PI) / 180;
  return [-(r * Math.sin(phi) * Math.cos(theta)), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)];
}

const hex = (c: string): [number, number, number] => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** A colour on a ramp of [value, colour] stops (linear, held at the ends), as the map's `interpolate`. */
export function ramp(stops: [number, string][], v: number): string {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [v1, c1] = stops[i];
    if (v <= v1) {
      const [v0, c0] = stops[i - 1], k = (v - v0) / (v1 - v0), a = hex(c0), b = hex(c1);
      return toHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    }
  }
  return stops[stops.length - 1][1];
}
const lerpStops = (stops: [number, number][], v: number): number => {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const [a, x] = stops[i - 1], [b, y] = stops[i]; return x + ((y - x) * (v - a)) / (b - a); }
  return stops[stops.length - 1][1];
};

// the map's paint (map/home-globe.ts for the quakes, map/global-layers-map.ts for the rest), in px on the globe
const QUAKE_COLOUR: [number, string][] = [[0, '#b8fdff'], [70, GLOBE_LOOK.live], [300, GLOBE_LOOK.liveDeep]];
const QUAKE_RADIUS: [number, number][] = [[2.5, 1], [4.5, 2.1], [6, 4.2], [7, 7], [8, 10.5], [9, 15.4]];
const AIR_COLOUR: [number, string][] = [[0, '#e7defc'], [15, '#a98af3'], [35, '#7440d6'], [75, '#3d1a8c'], [150, '#1b0a52']];
const FIRE_RADIUS: [number, number][] = [[0, 2.5], [50, 5], [500, 9]];
/** The globe is seen from afar: the map's level of detail at its lowest zoom. */
const GLOBE_ZOOM = 0;

/** Every point the globe draws now, the layers in the map's order (air under the fires, the ships, the aircraft). */
export function livePoints(l: LiveGlobe): GlobePoint[] {
  const d = l.draw, out: GlobePoint[] = [];
  if (d.on.has('quakes')) for (const q of l.quakes) {
    const r = lerpStops(QUAKE_RADIUS, q.mag);
    out.push({ layer: 'quakes', lat: q.lat, lng: q.lng, size: 2 * Math.max(3, r * 1.6) + 4, color: ramp(QUAKE_COLOUR, q.depth), shape: SHAPE.ring, angle: 0, alpha: lerpStops([[0, 1], [30, 0.35]], q.daysBefore) });
  }
  if (d.on.has('air')) for (const a of d.air) out.push({ layer: 'air', lat: a.lat, lng: a.lng, size: 9, color: ramp(AIR_COLOUR, a.pm25), shape: SHAPE.square, angle: 0, alpha: 0.9 });
  if (d.on.has('fires')) for (const f of lodFires(d.fires, GLOBE_ZOOM)) out.push({ layer: 'fires', lat: f.lat, lng: f.lng, size: 2 * lerpStops(FIRE_RADIUS, f.frp ?? 0) + 2, color: f.conf === 'h' ? '#ff5a1f' : '#ffa23a', shape: SHAPE.disc, angle: 0, alpha: 0.85 });
  if (d.on.has('ships')) for (const s of lodShips(d.ships, GLOBE_ZOOM)) out.push({ layer: 'ships', lat: s.lat, lng: s.lng, size: 10, color: '#7dffb0', shape: SHAPE.diamond, angle: 0, alpha: 1 });
  if (d.on.has('aircraft')) for (const a of lodAircraft(d.aircraft, GLOBE_ZOOM)) out.push({ layer: 'aircraft', lat: a.lat, lng: a.lng, size: 11, color: '#9be7ff', shape: SHAPE.arrow, angle: a.track ?? 0, alpha: 1 });
  if (d.on.has('satellites')) for (const s of d.sats) out.push({ layer: 'satellites', lat: s.lat, lng: s.lng, size: s.group === 'iss' ? 12 : 8, color: s.group === 'iss' ? '#ffffff' : s.group === 'earth-obs' ? '#ffd166' : '#c8b6ff', shape: SHAPE.disc, angle: 0, alpha: 1 });
  return out.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

/** Wind as short lines toward where it blows (core/wind.ts windSegments: the stronger, the longer), each cut in `parts`
 *  so a long one follows the Earth instead of passing under it. Pairs of [lat, lng] ends with the speed's colour. */
export function windLines(l: LiveGlobe, parts = 4): { a: [number, number]; b: [number, number]; color: string }[] {
  if (!l.draw.on.has('wind')) return [];
  const out: { a: [number, number]; b: [number, number]; color: string }[] = [];
  for (const p of l.draw.wind) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
    const len = Math.min(14, 2 + p.speed * 0.9), to = (((p.dir + 180) % 360) * Math.PI) / 180;
    const lat2 = Math.max(-85, Math.min(85, p.lat + len * Math.cos(to)));
    const lng2 = p.lng + (len * Math.sin(to)) / Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
    const color = ramp([[0, '#7fd4ff'], [10, '#d9f5ff'], [20, '#ffffff']], p.speed);
    for (let i = 0; i < parts; i++) {
      const k0 = i / parts, k1 = (i + 1) / parts;
      out.push({ a: [p.lat + (lat2 - p.lat) * k0, p.lng + (lng2 - p.lng) * k0], b: [p.lat + (lat2 - p.lat) * k1, p.lng + (lng2 - p.lng) * k1], color });
    }
  }
  return out;
}

/** The images over the Earth: NASA GIBS's EPSG:4326 WMS gives one equirectangular picture of the whole Earth, which
 *  the sphere's own texture coordinates take as they are (the surface's day map is laid the same way). */
export const GIBS_WMS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
export const NIGHT_LIGHTS_LAYER = 'VIIRS_Black_Marble';
/** The Black Marble composite's own date (core/satellite-night.ts asks the same). */
export const NIGHT_LIGHTS_DAY = '2016-01-01';
export type GlobeImage = 'daily-imagery' | 'night-lights';
export function gibsGlobeUrl(layer: GlobeImage, day: string, width = 2048): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(layer === 'night-lights' ? NIGHT_LIGHTS_DAY : day)) return null;
  const q = new URLSearchParams({ SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.1.1', LAYERS: layer === 'night-lights' ? NIGHT_LIGHTS_LAYER : DAILY_IMAGERY_LAYER, STYLES: '',
    SRS: 'EPSG:4326', BBOX: '-180,-90,180,90', WIDTH: String(width), HEIGHT: String(width / 2), FORMAT: 'image/jpeg', TIME: layer === 'night-lights' ? NIGHT_LIGHTS_DAY : day });
  return `${GIBS_WMS}?${q.toString()}`;
}
/** The pictures the globe asks for now (each once: live-overlay.ts keeps them by address). */
export function liveImages(l: LiveGlobe): { layer: GlobeImage; url: string }[] {
  const out: { layer: GlobeImage; url: string }[] = [];
  for (const layer of ['daily-imagery', 'night-lights'] as const) {
    if (!l.draw.on.has(layer)) continue;
    const url = gibsGlobeUrl(layer, l.draw.imageryDay);
    if (url) out.push({ layer, url });
  }
  return out;
}

const SOURCE: Record<GlobeLayerId, LiveId> = { quakes: 'quakes', satellites: 'satellites', wind: 'wind', 'daily-imagery': 'daily-imagery', 'night-lights': 'night-lights', aircraft: 'aircraft', fires: 'fires', air: 'air', ships: 'ships' };
/** The layers drawn now: on, and with something to draw (a picture once it is in). */
export function drawnLayers(l: LiveGlobe | null | undefined, imagesIn: ReadonlySet<GlobeImage> = new Set()): GlobeLayerId[] {
  if (!l) return [];
  const pts = new Set(livePoints(l).map((p) => p.layer));
  const out: GlobeLayerId[] = [];
  for (const id of ['daily-imagery', 'night-lights', 'quakes', 'wind', 'satellites', 'aircraft', 'fires', 'air', 'ships'] as GlobeLayerId[]) {
    if (!l.draw.on.has(id)) continue;
    if (id === 'daily-imagery' || id === 'night-lights' ? imagesIn.has(id) : id === 'wind' ? windLines(l, 1).length > 0 : pts.has(id)) out.push(id);
  }
  return out;
}
/** The credit line's part for the layers drawn (their sources' own words), none when nothing is drawn. */
export function liveCredit(ids: GlobeLayerId[], _lang: Lang): string {
  return ids.map((id) => liveSource(SOURCE[id])?.credit.text).filter((x): x is string => !!x).join('. ');
}
