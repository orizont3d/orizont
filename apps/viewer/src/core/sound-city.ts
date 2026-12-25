// The city that pulses with its sound. The motion is the hour: from 08:00 to 23:00 the caps sink with the traffic. An
// optional beat (off by default) makes the caps breathe on the export clock, its depth the cell's level, so even the
// decoration only repeats the estimate. An ESTIMATE by road class, not a measurement; said in the note.
import { cellDb, keyShift, volumeColour, type NoiseGrid } from './noise-volume';
import type { Lang } from './types';

export interface SoundCityLook {
  enabled: boolean;
  /** 'rise': a cap from the roof up, `metresPerDb` per dB above `floorDb` (the archive's bounce, read as a level);
   *  'roof': a thin plate on each roof in the level's colour, no height added. */
  mode: 'rise' | 'roof';
  /** Under this level a cap has no height and does not beat. */
  floorDb: number;
  metresPerDb: number;
  /** The plate's thickness in 'roof' mode (m). */
  plate: number;
  /** The cap's side as a share of the 25 m cell (gaps between neighbours). */
  footprint: number;
  /** Decorative beat, 0 = none (the default): the caps' height swings by this share at most, scaled by the level. */
  beat: number;
  /** Beats per second (on the export clock). */
  beatHz: number;
  opacity: number;
  /** Cells further than this from the map's centre (m) are not built; the layer rebuilds as the view moves. */
  radius: number;
  /** Under this zoom the layer draws nothing. */
  minZoom: number;
  /** Also cells with no building, standing on the ground (false: the roofs only, the city itself pulsing). */
  ground: boolean;
}

export const SOUND_CITY: SoundCityLook = { enabled: false, mode: 'rise', floorDb: 45, metresPerDb: 1.5, plate: 1.5, footprint: 0.78, beat: 0, beatHz: 0.5, opacity: 0.88, radius: 2500, minZoom: 12.5, ground: false };

/** The look from a theme's (or a step's merged) fx.soundCity over the defaults; nothing else of the theme is read. */
export function soundCityLook(theme?: { fx?: unknown }): SoundCityLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.soundCity;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...SOUND_CITY, ...(over as Partial<SoundCityLook>) } : { ...SOUND_CITY };
}

/** The cell's level at a local hour: its roads moved by the hour's key state, rail and runways as they are. */
export function levelAt(road: number, other: number, hour: number): number {
  return cellDb(road, other, keyShift(hour));
}

/** The cap's height (m) at a level: nothing at or under the floor. */
export const riseOf = (db: number, look: Pick<SoundCityLook, 'floorDb' | 'metresPerDb'>) => Math.max(0, db - look.floorDb) * look.metresPerDb;

/** How deep a cell may beat: 0 at the floor, 1 at 35 dB above it (80 dB with the default floor). */
export const beatDepth = (db: number, floorDb: number) => Math.max(0, Math.min(1, (db - floorDb) / 35));

/** A cell's beat phase in [0, 1) from its grid indices (a fixed hash: the same cell beats the same in every render). */
export function cellPhase(i: number, j: number): number {
  let h = (Math.imul(i | 0, 73856093) ^ Math.imul(j | 0, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The beat's height factor at `seconds` on the export clock (1 = no beat). The shader mirrors it. */
export function beatFactor(db: number, phase: number, seconds: number, look: Pick<SoundCityLook, 'beat' | 'beatHz' | 'floorDb'>): number {
  if (look.beat <= 0) return 1;
  return 1 + look.beat * beatDepth(db, look.floorDb) * Math.sin(2 * Math.PI * (look.beatHz * seconds + phase));
}

/** The cells the layer draws: those with a building (or all, with `ground`), within `radius` m of the local point
 *  (cx, cy), given the grid's own frame (metres east / north of its origin). Indices into the grid. */
export function soundCityCells(g: NoiseGrid, look: Pick<SoundCityLook, 'ground' | 'radius'>, cx: number, cy: number): number[] {
  const out: number[] = [], r2 = look.radius * look.radius;
  for (let k = 0; k < g.count; k++) {
    if (!look.ground && !(g.roof[k] > 0)) continue;
    const x = (g.i[k] + 0.5) * g.cell - cx, y = (g.j[k] + 0.5) * g.cell - cy;
    if (x * x + y * y <= r2) out.push(k);
  }
  return out;
}

/** The grid-frame metres of a lng / lat (the inverse of cellCentre's frame). */
export const gridLocal = (g: NoiseGrid, lng: number, lat: number): [number, number] => [(lng - g.origin[0]) * g.kx, (lat - g.origin[1]) * g.ky];

/** Per cell at an hour: the level, the cap's height and its colour (0..1 rgb), for the layer's attributes. */
export function capsAt(g: NoiseGrid, cells: number[], hour: number, look: SoundCityLook): { db: Float32Array; rise: Float32Array; rgb: Float32Array } {
  const db = new Float32Array(cells.length), rise = new Float32Array(cells.length), rgb = new Float32Array(cells.length * 3);
  const shift = keyShift(hour);
  cells.forEach((k, n) => {
    const d = cellDb(g.road[k], g.other[k], shift);
    db[n] = d;
    rise[n] = look.mode === 'roof' ? look.plate : riseOf(d, look);
    const c = volumeColour(d);
    rgb[n * 3] = c[0]; rgb[n * 3 + 1] = c[1]; rgb[n * 3 + 2] = c[2];
  });
  return { db, rise, rgb };
}

/** What the effect is and is not, for the panel / the clip's credit line. */
export function soundCityNote(lang: Lang, look: Pick<SoundCityLook, 'mode' | 'floorDb' | 'metresPerDb' | 'beat'>): string {
  const ro = lang === 'ro';
  const what = look.mode === 'rise'
    ? (ro ? `capacul de pe fiecare acoperiș = nivelul estimat la ora arătată, ${look.metresPerDb} m pentru fiecare dB peste ${look.floorDb}` : `the cap on each roof = the estimated level at the hour shown, ${look.metresPerDb} m for each dB above ${look.floorDb}`)
    : (ro ? 'culoarea fiecărui acoperiș = nivelul estimat la ora arătată' : 'each roof\'s colour = the estimated level at the hour shown');
  const beat = look.beat > 0 ? (ro ? '; pulsul e decorativ, adâncimea lui = același nivel' : '; the beat is decorative, its depth the same level') : '';
  return ro ? `Estimare după clasa străzii, nu măsurătoare: ${what}${beat}. Fără sunet.` : `Road-class estimate, not a measurement: ${what}${beat}. No audio.`;
}
