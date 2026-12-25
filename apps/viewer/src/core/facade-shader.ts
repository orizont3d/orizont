// Third-party code: see THIRD_PARTY.md (slop-newyork, MIT). The facade look
// on OUR buildings: the source's five facade styles (two pre-war masonries, three curtain walls), the running
// bond brickwork, the soot streaks, the stone band course every sixth storey, the ground floor's fascia, the coping,
// the double-hung sashes, the sills and their shadows, the lintel's and jamb's shade, the window units on a share of
// the windows, the grimy glazing, the common brick and parging of the party walls, the roofs' tone. Ported to GLSL in
// three/volumes-layer.ts (the source's is TSL on WebGPU); the numbers below are the source's (js/tsl-materials.js
// createPreWarBuildingMaterial and createCurtainWallMaterial, js/buildings.js `facades`).
// The footprints, heights, levels, materials and tagged colours stay the data's; the style, the brick, the soot, the
// window units and the rest are a look, named illustrative in the sources line. Off by default. Pure values and the
// tested twins of the shader's small formulas; no Three.js here.

export interface FacadeShaderLook {
  enabled: boolean;
  /** How much the style's own colour (limestone, red brick, the glass tints) replaces the theme's on a building
   *  without a tagged building:colour, 0..1; a tagged colour always wins. */
  colour: number;
  /** The running bond brickwork (courses of 0.24 m, bricks of 0.56 m, a tone per brick), 0..1. */
  brick: number;
  /** The soot streaks down the masonry, 0..1 (the source's 0.36 at 1). */
  soot: number;
  /** A stone band course every this many storeys on the walls that are not party walls; 0 = none (the source's 6). */
  beltEvery: number;
  /** The double-hung sashes (a meeting rail and a centre bar) on the windows above the ground floor, 0..1. */
  sash: number;
  /** The share of the upper windows with a window unit on the sill, 0..1 (the source's 0.12); decorative. */
  ac: number;
  /** The glazing's grime (a haze, more at the foot of the pane), 0..1. */
  grime: number;
  /** The party walls in common brick with patches of parging, 0..1. */
  party: number;
  /** The flat roofs in the trim's dark tone with a slow noise, 0..1. */
  roof: number;
  /** Curtain walls: a louvred plant storey every this many, from the fifth up (the source's 16); 0 = none; decorative. */
  mechEvery: number;
  /** Curtain walls: dark tower silhouettes in the panes' reflection, 0..1. The source's glass mirrors a skyline that is not
   *  there; 0 (ours) reflects the sky alone. */
  towers: number;
}
export const FACADE_SHADER: FacadeShaderLook = { enabled: false, colour: 1, brick: 1, soot: 1, beltEvery: 6, sash: 1, ac: 0.12, grime: 1, party: 1, roof: 1, mechEvery: 16, towers: 0 };

/** The source's five facade styles (js/buildings.js `facades`), in the source's order. `wall` is the masonry's stone or the glass tint,
 *  `trim` the trim stone or the frame, `glass` the masonry's window glass; the bay and the storey are the source's, kept here as
 *  the record (our storeys come from building:levels, our bay from fx.windows). */
export interface FacadeStyle { id: string; glass: boolean; wall: string; trim: string; pane: string; bay: number; storey: number; lit: number; warmth: number; reflectivity: number }
export const FACADE_STYLES: readonly FacadeStyle[] = [
  { id: 'limestone', glass: false, wall: '#d8cdb8', trim: '#9e937f', pane: '#1a2836', bay: 2.6, storey: 3.7, lit: 0.54, warmth: 0.80, reflectivity: 0 },
  { id: 'red-brick', glass: false, wall: '#a45a45', trim: '#cab9a0', pane: '#16222e', bay: 2.4, storey: 3.5, lit: 0.56, warmth: 0.86, reflectivity: 0 },
  { id: 'blue-glass', glass: true, wall: '#1a3a52', trim: '#3b4c5b', pane: '#1a3a52', bay: 2.7, storey: 3.9, lit: 0.60, warmth: 0.52, reflectivity: 0.92 },
  { id: 'bronze-glass', glass: true, wall: '#242220', trim: '#3c3631', pane: '#242220', bay: 2.5, storey: 3.8, lit: 0.64, warmth: 0.72, reflectivity: 0.88 },
  { id: 'silver-glass', glass: true, wall: '#264664', trim: '#b0bcc8', pane: '#264664', bay: 2.9, storey: 4.1, lit: 0.58, warmth: 0.48, reflectivity: 0.95 },
];

/** The fixed numbers of the source's masonry shader, shared by the GLSL (interpolated into it) and the tests. */
export const FACADE_NUMBERS = {
  brickH: 0.24, brickL: 0.56, mortar: 0.016, mortarDark: 0.62, brickTone: 0.14, brickWarm: 0.12,
  sootGone: 180, soot: 0.36, sootColour: '#4a4236',
  belt: [0.86, 1.0] as const, beltTrim: 0.62, fasciaTrim: 0.28, copingTrim: 0.8, coping: 0.32, beltShadow: 0.32,
  sashY: 0.52, sashX: 0.5, sashYHalf: 0.012, sashXHalf: 0.009, sashXGain: 0.55,
  acHalf: 0.19, acHeight: 0.22, acShadow: 0.42,
  lintel: 0.14, lintelShade: 0.58, jamb: 0.08, jambShade: 0.42, sillOut: 0.045, sillTop: 0.032, sillUnder: 0.075, sillLit: 0.24, sillShade: 0.42,
  grime: 0.52, grimeSoot: 0.35, grimePool: 0.36, grimeMax: 0.9, frame: 0.46,
  /** The source's reference window in its cell: half the bay and 58 % of the storey, centred (windowRatioX / windowRatioY). */
  windowRatio: [0.5, 0.58] as const,
  /** The curtain wall: the mullion's thickness and the spandrel's share of the storey (cell units), the pane's grime. */
  mullion: 0.075, spandrel: 0.2, curtainGrime: 0.56, curtainPool: 0.32, curtainGrimeMax: 0.92,
} as const;

/** The style of one building, 0..4 into FACADE_STYLES. The source's rule (js/buildings.js): built before 1945 -> limestone
 *  (80 %) or red brick; before 1980 -> limestone (55 %) or bronze glass; later or unknown -> blue glass (60 %) or silver
 *  glass, by the building's tone. Ours keeps the data first: what the facade already is (glass or not, from
 *  building:material or the recorded use, core/facade-mix.ts) decides the family, a brick material is the red brick,
 *  and the year only chooses inside the family. `tone` is the building's own 0..1 (its seed). */
export function facadeStyle(b: { glass: boolean; brick?: boolean; year?: number | null; tone: number }): number {
  const year = typeof b.year === 'number' && b.year > 0 ? b.year : null;
  if (b.glass) return year !== null && year < 1980 ? 3 : b.tone < 0.6 ? 2 : 4;
  if (b.brick) return 1;
  return b.tone < 0.8 ? 0 : 1;
}

/** The building's tone from its seed (0..1, core/walls seedOf): a second, independent 0..1. */
export const facadeTone = (seed: number): number => { const x = seed * 91.37 + 0.137; return x - Math.floor(x); };

/** A masonry building's wall colour in the look, for the layers that draw its other walls (the roofs' gables): the
 *  style's own, by the same rule as the volumes; null for a place of worship (it keeps its own look) or when the look
 *  does not colour (colour 0). A tagged building:colour is the caller's to prefer. `material` is building-look's index
 *  (1 = brick). */
export function facadeWall(b: { material: number; worship: boolean; year?: number | null; seed: number }, look: Pick<FacadeShaderLook, 'enabled' | 'colour'>): string | null {
  if (!look.enabled || !(look.colour >= 0.5) || b.worship) return null;
  return FACADE_STYLES[facadeStyle({ glass: false, brick: b.material === 1, year: b.year, tone: facadeTone(b.seed) })].wall;
}

/** The style rides on the facade's material attribute: material (0..7) + 16 x (style + 1); 0 style = the look is off
 *  for that building. The shader's decode is the same two lines. */
export const STYLE_STEP = 16;
export const encodeStyle = (material: number, style: number | null): number => material + (style === null ? 0 : STYLE_STEP * (style + 1));
export function decodeStyle(code: number): { material: number; style: number | null } {
  const c = Math.floor(code + 0.5), s = Math.floor(c / STYLE_STEP);
  return { material: c % STYLE_STEP, style: s > 0 ? s - 1 : null };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = (x: number) => x - Math.floor(x);

/** The source's lineAA: the coverage of a band of half width `hw` round 0 at `c`, with the pixel's footprint `aa`; a band
 *  thinner than a pixel is widened to it and dimmed by the same ratio, so its light is kept. */
export function lineAA(c: number, hw: number, aa: number): number {
  const a = Math.max(aa, 1e-4), eff = Math.max(hw, a * 0.5);
  return (1 - smooth(eff - a, eff + a, Math.abs(c))) * Math.min(1, hw / eff);
}
/** The source's gridLine: the same band repeated every `period` (the joint lines of the brickwork). */
export function gridLine(coord: number, period: number, hw: number, aa: number): number {
  const g = coord / period, d = 0.5 - Math.abs(fract(g) - 0.5);
  return lineAA(d, hw / period, aa / period);
}
/** The brick a point lies in (running bond: every other course offset by half a brick): its column and course. */
export function brickCell(along: number, up: number): [number, number] {
  const row = Math.floor(up / FACADE_NUMBERS.brickH);
  return [Math.floor(along / FACADE_NUMBERS.brickL + (((row % 2) + 2) % 2) * 0.5), row];
}
/** Is this storey (0 = the ground floor) the one the band course covers? The last of every `every`; 0 = never. */
export const beltStorey = (storey: number, every: number): boolean => every >= 1 && ((Math.floor(storey) % every) + every) % every >= every - 1;
/** The band course's share at a height in storeys: the top 14 % of every group of `every` storeys. */
export function beltAt(storeys: number, every: number): boolean {
  if (!(every >= 1)) return false;
  const p = fract(storeys / every);
  return p >= FACADE_NUMBERS.belt[0];
}
/** The soot's strength for a streak value (0..1 noise) at a height (m): none above 180 m, at most 0.36. */
export const sootAt = (streak: number, height: number): number => smooth(0.25, 0.78, streak) * (1 - smooth(0, FACADE_NUMBERS.sootGone, height)) * FACADE_NUMBERS.soot;
/** The glazing's haze: the source's base 0.52, plus the wall's soot and the dirt pooled in the lowest third of the pane. */
export const grimeAt = (soot: number, paneV: number): number => Math.min(FACADE_NUMBERS.grimeMax, Math.max(0, FACADE_NUMBERS.grime + soot * FACADE_NUMBERS.grimeSoot + (1 - smooth(0, 0.32, paneV)) * FACADE_NUMBERS.grimePool));
/** Does a window carry a unit? `rand` its own 0..1; the share is the look's (the source's 12 %: rand >= 0.88). */
export const hasUnit = (rand: number, share: number): boolean => share > 0 && rand >= 1 - share;

/** fx.windows for the source's reference window on a bay and a storey (m): half the bay wide, 58 % of the storey tall, centred. */
export function facadeWindow(bay: number, storey: number): { spacing: number; storey: number; width: number; height: number; sill: number } {
  const [rx, ry] = FACADE_NUMBERS.windowRatio;
  return { spacing: bay, storey, width: bay * rx, height: storey * ry, sill: storey * (1 - ry) / 2 };
}

/** `#rrggbb` as a GLSL vec3 of its raw sRGB values (the facade's colours are drawn so, before the frame's grade). */
export function glslColour(hex: string): string {
  const v = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4));
  return `vec3(${v.join(', ')})`;
}
