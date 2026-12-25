// Coloured roofs, apart from the walls, next to the grey-blue glass of the tall buildings (fx.extrusion.glass,
// modules/cladiri-3d). Illustrative: the colours are not the roofs' real ones. A thin cap of `cap` metres on the
// top of each building the glass leaves out: `share` of them in `color` (orange), the rest in `rest` (cream), the
// pick a fixed function of the building's id (the last hex digit of its Overture uuid), so every render and every
// zoom picks the same roofs (N7). `landmarks` gives a building (by id) its own roof colour. Pure here: the MapLibre
// style values; map/roof-colors.ts adds the one fill-extrusion layer that draws them.
import { INFERRED_GABLE_H, ROOF_SHAPES, UNKNOWN_H } from './building-look';
import { GREEN_ROOF_FILTER } from './green-roof';

export interface RoofColorsLook {
  enabled: boolean;
  /** The share of roofs in `color`, 0..1 (in sixteenths: the id's last hex digit). */
  share: number;
  color: string;
  rest: string;
  /** The cap's thickness, metres (its sides show as a band under the eave). */
  cap: number;
  /** Also cap the buildings without a height of their own (drawn at UNKNOWN_H, their walls stay grey). */
  unknown: boolean;
  /** A roof colour of its own per building id (the landmarks). */
  landmarks: Record<string, string>;
  /** The roofs that could
   *  take a garden (core/green-roof.ts: flat, or a footprint of 0.05 ha or more) in this colour; null leaves them to
   *  `color` / `rest`. Illustrative, like the rest of the colours. */
  green: string | null;
  /** Cap only those roofs (the overview: the green roofs alone, the rest of the city as it is). */
  greenOnly: boolean;
}
export const ROOF_COLORS: RoofColorsLook = { enabled: false, share: 0.25, color: '#d9733f', rest: '#efe3c8', cap: 0.6, unknown: true, landmarks: {}, green: null, greenOnly: false };

/** The look of a theme (its fx.roofColors over the defaults), without fx.ts knowing it. */
export function roofColorsLook(fx: Record<string, unknown> | undefined): RoofColorsLook {
  const o = (fx?.roofColors ?? {}) as Partial<RoofColorsLook>;
  return { ...ROOF_COLORS, ...o, landmarks: { ...ROOF_COLORS.landmarks, ...(o.landmarks ?? {}) } };
}

const HEX = '0123456789abcdef';
/** How many of the 16 last digits pick `color`. */
export const pickedDigits = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 16);
/** The same pick as the style's expression, for tests and the lab: true = `color`. */
export function picked(id: string, share: number): boolean {
  const i = HEX.indexOf(('z' + id).slice(-1).toLowerCase());
  return i >= 0 && i < pickedDigits(share);
}

type Expr = unknown[];
const ID: Expr = ['coalesce', ['get', 'id'], ''];
// 'z' in front: a building without an id ends in 'z', no hex digit, so `rest`
const ZID: Expr = ['concat', 'z', ID];
const lastDigit: Expr = ['index-of', ['downcase', ['slice', ZID, ['-', ['length', ZID], 1]]], HEX];

/** The top the walls are drawn to (modules/cladiri-3d: own height, an inferred gable's house, else UNKNOWN_H). */
const top: Expr = ['coalesce', ['get', 'h'], ['case', ['all', ['==', ['get', 'roof_src'], 'inferred'], ['match', ['get', 'roof'], [...ROOF_SHAPES], true, false]], INFERRED_GABLE_H, UNKNOWN_H]];

/** The cap layer's filter, colour, base and height. `glassFromH` > 0 leaves the glass buildings out; `roofsOn` leaves
 *  out the pitched roofs the roofs layer draws (their walls stop at the eave, the roof is that layer's). */
export function roofCapStyle(look: RoofColorsLook, glassFromH: number, roofsOn: boolean) {
  const keep: Expr[] = [];
  if (!look.unknown) keep.push(['!=', ['get', 'h'], null]);
  if (glassFromH > 0) keep.push(['<', ['coalesce', ['get', 'h'], 0], glassFromH]);
  if (roofsOn) keep.push(['!', ['match', ['get', 'roof'], [...ROOF_SHAPES], true, false]]);
  if (look.green && look.greenOnly) keep.push(GREEN_ROOF_FILTER as unknown as Expr);
  const filter: Expr = keep.length ? ['all', ...keep] : ['boolean', true];
  const byShare: Expr = ['case', ['all', ['>=', lastDigit, 0], ['<', lastDigit, pickedDigits(look.share)]], look.color, look.rest];
  const marks = Object.entries(look.landmarks);
  const shared: Expr = look.green ? ['case', GREEN_ROOF_FILTER as unknown as Expr, look.green, byShare] : byShare;
  const color: Expr = marks.length ? ['match', ID, ...marks.flat(), shared] : shared;
  return { filter, color, base: top, height: ['+', top, look.cap] as Expr };
}
