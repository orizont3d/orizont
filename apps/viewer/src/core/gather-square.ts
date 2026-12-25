// The particles are a picture of the sum; their number is the data (one per 0.1 ha), their paths and timing are
// not. Pure: a particle's place at a stage.
import { rnd, smooth, clamp01, type CarPark } from './park-fx-common';

export interface GatherSquareLook { enabled: boolean; /** Hectares per particle. */ perHa: number; /** The arc's top (m). */ arc: number; color: string; /** The share of the phase a particle's flight takes. */ flight: number }
export const GATHER_SQUARE: GatherSquareLook = { enabled: false, perHa: 0.1, arc: 160, color: '#9ee37d', flight: 0.6 };

export interface Flyer { from: [number, number]; to: [number, number]; seed: number; /** Its car park's index. */ park: number }

/** The particles: each car park's count (its hectares / perHa, rounded, at least one), sources sorted west to east and
 *  matched to the square's grid cells sorted the same way (fewer crossings); `from` / `to` in the caller's local
 *  metres (the square centred on 0, 0). */
export function flyers(parks: CarPark[], local: [number, number][], side: number, perHa: number): Flyer[] {
  const src: { p: [number, number]; seed: number; park: number }[] = [];
  parks.forEach((p, i) => { const n = Math.max(1, Math.round(p.ha / perHa)); for (let k = 0; k < n; k++) src.push({ p: local[i], seed: i * 1031 + k + 1, park: i }); });
  src.sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]);
  const cols = Math.ceil(Math.sqrt(src.length)), cell = side / cols;
  const cells: [number, number][] = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < cols; r++) cells.push([-side / 2 + (c + 0.5) * cell, -side / 2 + (r + 0.5) * cell]);
  return src.map((s, i) => ({ from: s.p, to: cells[i], seed: s.seed, park: s.park }));
}

/** A particle at stage `square` (0..1): x, y, the arc's height and how settled it is (0 flying, 1 landed); null
 *  before its start (it waits on its car park, unseen). */
export function flyerAt(f: Flyer, square: number, look: Pick<GatherSquareLook, 'arc' | 'flight'>): { x: number; y: number; z: number; landed: number } | null {
  const start = rnd(f.seed, 3) * (1 - look.flight);
  const u = clamp01((square - start) / look.flight);
  if (square <= start) return null;
  const e = smooth(u);
  return { x: f.from[0] + (f.to[0] - f.from[0]) * e, y: f.from[1] + (f.to[1] - f.from[1]) * e, z: look.arc * Math.sin(Math.PI * u) * (0.7 + 0.3 * rnd(f.seed, 4)), landed: u };
}

export const gatherSquareNote = (lang: 'en' | 'ro', n: number, perHa: number) => lang === 'ro'
  ? `Pătratul adunat: ${n} particule, una la ${String(perHa).replace('.', ',')} ha din fiecare parcare la sol (OpenStreetMap, ODbL), umplu pătratul de 86 ha la scară reală; drumurile lor sunt ilustrative.`
  : `The gathered square: ${n} particles, one per ${perHa} ha of each surface car park (OpenStreetMap, ODbL), fill the 86 ha square at true scale; their paths are illustrative.`;
