// The orthophoto on the ground of a realistic look. The MApN 1:5000 orthophoto (1.5 m, flown 2017-2020, CC BY 4.0,
// tier A; the place's `ortho` source and its credit `mapn-ortho`) as one raster layer over the land fills and the
// hillshade, under the water, the buildings, the roads, the labels and the data. It comes in between z12.5 and z13.5
// (no tile is asked under z12.5: the layer's minzoom), its colour drained far out and a little close in. Two states,
// set as paint only (no source or layer is added again between steps): `thematic` and `night` (the photo is a daytime
// picture: dimmed after dark). Off unless a look asks (realism-baza). Pure: the paint, the plan and the order;
// map/ground-imagery.ts puts them on the map.
import type { Place } from './types';

export interface GroundImageryLook {
  enabled: boolean;
  /** The place's source id (places/<id>/place.json `sources`). */
  source: string;
  /** Under this zoom nothing is drawn or asked; whole from `fullZoom`. */
  minZoom: number;
  fullZoom: number;
  opacity: number;
  /** The colour close in (`nearZoom`) and far out (`farZoom`), interpolated on the zoom. */
  saturation: number;
  farSaturation: number;
  farZoom: number;
  nearZoom: number;
  contrast: number;
  brightnessMax: number;
  fade: number;
  /** A step with data (preset `tematic`): the ground drained and faint under the ramp. */
  thematic: boolean;
  thematicSaturation: number;
  thematicBrightnessMin: number;
  thematicOpacity: number;
  /** After dark (preset `noapte`): the daytime photo dimmed. */
  night: boolean;
  nightBrightnessMax: number;
  nightSaturation: number;
}

export const GROUND_IMAGERY: GroundImageryLook = {
  enabled: false, source: 'ortho', minZoom: 12.5, fullZoom: 13.5, opacity: 1,
  saturation: -0.25, farSaturation: -0.55, farZoom: 13, nearZoom: 16, contrast: 0.08, brightnessMax: 0.92, fade: 200,
  thematic: false, thematicSaturation: -1, thematicBrightnessMin: 0.55, thematicOpacity: 0.55,
  night: false, nightBrightnessMax: 0.35, nightSaturation: -0.6,
};

export const GROUND_IMAGERY_LAYER = 'fx:ground-imagery';

type Paint = Record<string, unknown>;
/** The layer's paint for a look: every property is always set (so a state change is a plain setPaintProperty). */
export function groundImageryPaint(g: GroundImageryLook): Paint {
  const opacity = g.thematic ? g.thematicOpacity : g.opacity;
  const saturation = g.thematic ? g.thematicSaturation : g.night ? g.nightSaturation : g.nearZoom > g.farZoom && g.farSaturation !== g.saturation ? ['interpolate', ['linear'], ['zoom'], g.farZoom, g.farSaturation, g.nearZoom, g.saturation] : g.saturation;
  return {
    'raster-opacity': ['interpolate', ['linear'], ['zoom'], g.minZoom, 0, Math.max(g.minZoom + 0.01, g.fullZoom), opacity],
    'raster-saturation': saturation,
    'raster-contrast': g.contrast,
    'raster-brightness-min': g.thematic ? g.thematicBrightnessMin : 0,
    'raster-brightness-max': g.night ? Math.min(g.brightnessMax, g.nightBrightnessMax) : g.brightnessMax,
    'raster-fade-duration': g.fade,
  };
}

/** The opacity the layer has at a zoom (the expression above, evaluated): for the tests and the legend. */
export function groundImageryOpacityAt(g: GroundImageryLook, zoom: number): number {
  const top = g.thematic ? g.thematicOpacity : g.opacity, full = Math.max(g.minZoom + 0.01, g.fullZoom);
  if (zoom <= g.minZoom) return 0;
  if (zoom >= full) return top;
  return ((zoom - g.minZoom) / (full - g.minZoom)) * top;
}

/** What to draw: the place's source and its credit, or null (look off, or the place has no such raster: "null over
 *  wrong", no other imagery is put in its place). */
export function groundImageryPlan(place: Pick<Place, 'id' | 'sources' | 'credits'>, g: GroundImageryLook): { source: string; key: string; credit: { text: string; license?: string; tier?: string; url?: string } | null } | null {
  if (!g.enabled) return null;
  const src = place.sources?.[g.source];
  if (!src || src.kind !== 'pmtiles-raster') return null;
  const c = src.credit ? place.credits?.[src.credit] : undefined;
  return { source: g.source, key: `${place.id}/${g.source}`, credit: c ? { text: c.text, license: (c as { license?: string }).license, tier: (c as { tier?: string }).tier, url: c.url } : null };
}

type L = { id: string; type: string; 'source-layer'?: string };
/** Where the layer goes: over the land fills and the hillshade, under the first line (the roads), and the vector
 *  water and the 2D buildings lifted over it (the photo's water is of 2017-2020; the mirror needs today's polygons).
 *  Returns the layer to insert before, and the fills to move up over the photo (in their order). Pure. */
export function groundImageryOrder(layers: L[]): { before: string | undefined; lift: string[] } {
  const own = (l: L) => l.id === GROUND_IMAGERY_LAYER;
  const rest = layers.filter((l) => !own(l));
  const lastHill = rest.reduce((k, l, i) => (l.type === 'hillshade' ? i : k), -1);
  const cover = (l: L) => l.type === 'line' || l.type === 'symbol' || l.type === 'fill-extrusion' || l.type === 'custom' || l.type === 'circle' || l.id.startsWith('od:');
  const at = rest.findIndex((l, i) => i > lastHill && cover(l));
  const before = at >= 0 ? rest[at].id : undefined;
  const end = at >= 0 ? at : rest.length;
  const lift = rest.slice(0, end).filter((l) => l.type === 'fill' && (l['source-layer'] === 'water' || l['source-layer'] === 'building')).map((l) => l.id);
  return { before, lift };
}
