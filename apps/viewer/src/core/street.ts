import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { FOOTWAY_METRES, ROAD_METRES } from '../three/roads';
import type { Theme } from './types';

export interface StreetLook {
  /** The asphalt, the footway beside it, the kerb line between them and the paint of the markings. */
  asphalt: string;
  footway: string;
  kerb: string;
  marking: string;
  /** Opacity of the markings (lane lines, edge lines, crossings) at street level. */
  markingOpacity: number;
  /** Grain on the asphalt, 0 (flat) to 1 (strong): a tiled noise over the carriageway. */
  grain: number;
  /** Dashed lane dividers on the wide roads and solid edge lines; zebra stripes on the crossings. */
  lanes: boolean;
  crossings: boolean;
}

/** The road classes drawn with lane dividers (two lanes a way) and with edge lines. */
export const LANE_CLASSES = ['motorway', 'trunk', 'primary'];
export const EDGE_CLASSES = ['motorway', 'trunk', 'primary', 'secondary'];
/** Lane marking widths in metres (the paint on the road), and a crossing's width across the street. */
export const MARKING = { centre: 0.15, lane: 0.12, edge: 0.12, crossingWidth: 3, stripe: 0.5 };

// Colours: hex in, hex out, mixed in sRGB (enough for grey asphalt).
function parse(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
function mix(a: string, b: string, wb: number): string {
  const pa = parse(a), pb = parse(b);
  return toHex(pa.map((v, i) => v * (1 - wb) + pb[i] * wb));
}

/** The look of the streets for a theme: its `street` tokens over defaults from the palette. */
export function streetLook(theme?: Pick<Theme, 'mode' | 'palette' | 'street'>): StreetLook {
  const dark = (theme?.mode ?? 'dark') === 'dark';
  const bg = theme?.palette.bg ?? '#040e14', ink = theme?.palette.ink ?? '#d2ffff';
  const defaults: StreetLook = dark
    ? { asphalt: mix(bg, ink, 0.14), footway: mix(bg, ink, 0.26), kerb: mix(bg, ink, 0.45), marking: mix(ink, bg, 0.4), markingOpacity: 0.9, grain: 0.12, lanes: true, crossings: true }
    : { asphalt: mix(bg, ink, 0.2), footway: mix(bg, ink, 0.1), kerb: mix(bg, ink, 0.3), marking: mix(ink, bg, 0.5), markingOpacity: 0.9, grain: 0.3, lanes: true, crossings: true };
  const s = theme?.street ?? {};
  const out = { ...defaults, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== null)) } as StreetLook;
  out.grain = Math.min(1, Math.max(0, out.grain));
  out.markingOpacity = Math.min(1, Math.max(0, out.markingOpacity));
  return out;
}

/** A tile of grain for the asphalt: grey noise with a soft alpha, drawn once per theme (RGBA bytes, `size` square). */
export function grainTile(size = 64, seed = 7): Uint8ClampedArray {
  const px = new Uint8ClampedArray(size * size * 4);
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < size * size; i++) {
    const v = rnd();
    const light = v > 0.5;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = light ? 255 : 0;
    px[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 90);
  }
  return px;
}

/** Zoom stops for widths in metres on the ground: base-2 exponential between them is exact, but MapLibre does not
 *  extrapolate past the last stop, so it must be the deepest zoom the map reaches. */
export const METRE_STOPS = [15, 24];

/** The pixel width of `metres` at `zoom` and `lat`, as the expressions give it. */
export function metresToPixels(metres: number, zoom: number, lat: number): number {
  return metres * Math.pow(2, zoom) / (78271.51696 * Math.cos((lat * Math.PI) / 180));
}

/** `metres` on the ground as a camera-only zoom expression (no feature data in it: see streetLayers). */
export function metresExpr(metres: number, lat: number): ExpressionSpecification {
  return ['interpolate', ['exponential', 2], ['zoom'], ...METRE_STOPS.flatMap((z) => [z, metresToPixels(metres, z, lat)])] as unknown as ExpressionSpecification;
}

/** The street as a surface, as MapLibre line layers: one layer per road class and part, every width and offset a
 *  camera-only expression. A width that depends on the feature (a `match` on the class inside the zoom curve) is
 *  evaluated by MapLibre per TILE at the tile's own zoom, clamped to one level above it, so in a pitched view the far
 *  tiles (loaded at a lower zoom) draw the street several times too narrow, and anything drawn in true metres beside
 *  it (the traffic, the car) seems to leave the asphalt. Per-class layers keep the widths at the map's zoom everywhere.
 *  Order: every footway, then every kerb, then every carriageway, then the paint, so a wide road's footway never
 *  covers a narrow road's asphalt at a junction. */
export function streetLayers(source: string, look: StreetLook, lat: number, grainImage?: string): LayerSpecification[] {
  const M = (metres: number) => metresExpr(metres, lat);
  const isLine: ExpressionSpecification = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  const ofClass = (cls: string): ExpressionSpecification => ['all', isLine, ['==', ['get', 'class'], cls], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as ExpressionSpecification;
  const fade: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 15, 0, 16, 1] as unknown as ExpressionSpecification;
  const paintFade: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 16, 0, 17, look.markingOpacity] as unknown as ExpressionSpecification;
  const surface = { source, 'source-layer': 'transportation', minzoom: 15, layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const } };
  const paint = { source, 'source-layer': 'transportation', minzoom: 16, layout: { 'line-cap': 'butt' as const, 'line-join': 'round' as const } };
  const classes = Object.entries(ROAD_METRES);
  const out: LayerSpecification[] = [];
  for (const [cls, w] of classes) out.push({ id: `fx:street:footway:${cls}`, type: 'line', ...surface, filter: ofClass(cls), paint: { 'line-color': look.footway, 'line-width': M(w + 2 * FOOTWAY_METRES), 'line-opacity': fade } });
  for (const [cls, w] of classes) out.push({ id: `fx:street:kerb:${cls}`, type: 'line', ...surface, filter: ofClass(cls), paint: { 'line-color': look.kerb, 'line-width': M(w + 0.3), 'line-opacity': fade } });
  for (const [cls, w] of classes) out.push({ id: `fx:street:carriageway:${cls}`, type: 'line', ...surface, filter: ofClass(cls), paint: { 'line-color': look.asphalt, 'line-width': M(w), 'line-opacity': fade } });
  if (grainImage && look.grain > 0) {
    for (const [cls, w] of classes) out.push({ id: `fx:street:grain:${cls}`, type: 'line', ...surface, filter: ofClass(cls), paint: { 'line-pattern': grainImage, 'line-width': M(w), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, look.grain] as unknown as ExpressionSpecification } });
  }
  for (const [cls] of classes) {
    if (cls === 'service') continue;
    out.push({ id: `fx:street:centre:${cls}`, type: 'line', ...paint, filter: ['all', ofClass(cls), ['!=', ['get', 'oneway'], 1]] as unknown as ExpressionSpecification,
      paint: { 'line-color': look.marking, 'line-width': M(MARKING.centre), 'line-dasharray': [20, 20], 'line-opacity': paintFade } });
  }
  if (look.lanes) {
    for (const [cls, w] of classes) {
      for (const side of [-1, 1] as const) {
        const tag = side < 0 ? 'l' : 'r';
        if (LANE_CLASSES.includes(cls)) out.push({ id: `fx:street:lane:${cls}:${tag}`, type: 'line', ...paint, filter: ofClass(cls),
          paint: { 'line-color': look.marking, 'line-width': M(MARKING.lane), 'line-offset': M(side * w / 4), 'line-dasharray': [25, 25], 'line-opacity': paintFade } });
        if (EDGE_CLASSES.includes(cls)) out.push({ id: `fx:street:edge:${cls}:${tag}`, type: 'line', ...paint, filter: ofClass(cls),
          paint: { 'line-color': look.marking, 'line-width': M(MARKING.edge), 'line-offset': M(side * (w / 2 - 0.3)), 'line-opacity': paintFade } });
      }
    }
  }
  if (look.crossings) {
    // A crossing is a short way across the street (OpenMapTiles `subclass: crossing`); dashes along it are stripes
    // across it: the zebra, 3 m wide, 0.5 m stripes.
    out.push({ id: 'fx:street:crossing', type: 'line', ...paint, filter: ['all', isLine, ['==', ['get', 'subclass'], 'crossing']] as unknown as ExpressionSpecification,
      paint: { 'line-color': look.marking, 'line-width': M(MARKING.crossingWidth), 'line-dasharray': [MARKING.stripe / MARKING.crossingWidth, MARKING.stripe / MARKING.crossingWidth], 'line-opacity': paintFade } });
  }
  return out;
}

/** True when an expression reads feature data anywhere inside it. */
export function readsFeature(expr: unknown): boolean {
  if (!Array.isArray(expr)) return false;
  if (expr[0] === 'get' || expr[0] === 'has' || expr[0] === 'properties' || expr[0] === 'feature-state') return true;
  return expr.some(readsFeature);
}

/** Wet asphalt: every road class darkened in true metres, from zoom 13, one layer per class like the surface (see
 *  streetLayers); a model of the look of wet streets, on only for the hours after real rain. */
export function wetLayers(source: string, lat: number, opacity: number): LayerSpecification[] {
  const isLine: ExpressionSpecification = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  return Object.entries(ROAD_METRES).map(([cls, w]) => ({
    id: `fx:street:wet:${cls}`, type: 'line', source, 'source-layer': 'transportation', minzoom: 13,
    filter: ['all', isLine, ['==', ['get', 'class'], cls], ['!=', ['get', 'brunnel'], 'tunnel']] as unknown as ExpressionSpecification,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#000000', 'line-width': metresExpr(w, lat), 'line-opacity': opacity },
  }) as LayerSpecification);
}
