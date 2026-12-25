// Trams, electric buses and cyclists in the utopian city, and fewer, more realistic cars. The lines are real (the
// basemap's OpenStreetMap ways: railway=tram, the main roads, highway=cycleway; ODbL); the vehicles, how many and
// when are illustrative, said in the note. Pure: the look, the cars' palette and grouping, the lines chained from
// tile pieces and the vehicles' places along a line at a time. No Math.random: every place comes from a seed and
// the clock.

export interface TransitLook {
  enabled: boolean;
  /** Metres of track between two trams on a line (one tram per this many metres, seeded gaps). 0 = no trams. */
  tramEvery: number;
  /** Metres of main road between two electric buses, per direction. 0 = no buses. */
  busEvery: number;
  /** Metres of cycleway between two cyclists, per direction. 0 = no cyclists. */
  bikeEvery: number;
  /** Speeds in m/s: a tram in town (~20 km/h), a bus (~25 km/h), a cyclist (~16 km/h). */
  tramSpeed: number;
  busSpeed: number;
  bikeSpeed: number;
  /** Scale on the hour's car traffic (the road shader's stripes by day and light streams by night): 1 = as modelled. */
  carShare: number;
  /** From this zoom (the vehicles are small; under it the layer draws nothing). */
  minZoom: number;
}
/** The directions a bus runs on a road,
 *  along its geometry only where OSM maps it one way (OpenMapTiles oneway 1 / -1, the -1 pieces turned before). Pure. */
export const busDirs = (oneway: boolean): readonly (1 | -1)[] => (oneway ? [1] : [1, -1]);

export const TRANSIT: TransitLook = { enabled: false, tramEvery: 420, busEvery: 650, bikeEvery: 70, tramSpeed: 5.5, busSpeed: 7, bikeSpeed: 4.4, carShare: 1, minZoom: 15 };

/** A tram is three sections (an articulated low-floor car ~30 m long): their length and the gap of the joint. */
export const TRAM_SECTION = 9.6;
export const TRAM_JOINT = 0.6;
export const TRAM_SECTIONS = 3;
export const TRAM_LENGTH = TRAM_SECTIONS * TRAM_SECTION + (TRAM_SECTIONS - 1) * TRAM_JOINT;
export const BUS_LENGTH = 12;

const fract = (x: number) => x - Math.floor(x);
/** A hash in 0..1 of two numbers (the same as the cars' layer). */
export const hash2 = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

/** Real car colours, weighted as the European fleet (grey, white, black, silver, dark blue, a discreet red, a dark
 *  green, a beige): a common mix, not Cluj-Napoca's register. */
export const REAL_CAR_COLOURS: [string, number][] = [
  ['#7d8186', 0.24], ['#e6e7e4', 0.22], ['#1c1e21', 0.19], ['#b3b6b9', 0.12], ['#253552', 0.1], ['#7a1f1f', 0.06], ['#2f3d33', 0.04], ['#b9ad96', 0.03],
];
/** A car's colour by its seed (0..1), weighted. */
export function realCarColour(seed: number): string {
  let acc = 0;
  for (const [c, w] of REAL_CAR_COLOURS) { acc += w; if (seed < acc) return c; }
  return REAL_CAR_COLOURS[0][0];
}

/** Cars come in groups with gaps between them (a light just turned green upstream, then nothing): slot i of a lane is
 *  in a group when its group's own seed says so; inside a group the slots fill at about twice the share. Returns the
 *  share to compare the slot's seed with (0 = a gap). Groups of 3..8 slots. */
export function platoonShare(laneSeed: number, i: number, share: number): number {
  const size = 3 + Math.floor(hash2(laneSeed, 5.3) * 6);
  const g = Math.floor((i + hash2(laneSeed, 7.1) * size) / size);
  const on = hash2(laneSeed * 13 + g, 2.9) < 0.5;
  return on ? Math.min(0.95, share * 2) : 0;
}

/** A small seeded shift of a car inside its slot (metres), so the gaps are not all equal: within +-17.5 % of the slot. */
export const slotJitter = (seed: number, slot: number) => (hash2(seed, 9.7) - 0.5) * 0.35 * slot;

/** Pieces of lines (tile pieces, OSM ways) chained end to start where they meet (within `tol` metres), so a vehicle
 *  can run past the end of a way: greedy, the first piece that continues the line, reversed if it must be. */
export function chainLines(parts: [number, number][][], tol = 0.75): [number, number][][] {
  const left = parts.filter((p) => p.length >= 2).map((p) => p.slice());
  const near = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;
  const out: [number, number][][] = [];
  while (left.length) {
    let line = left.shift()!;
    for (let grew = true; grew;) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const p = left[i], end = line[line.length - 1], start = line[0];
        if (near(end, p[0])) line = line.concat(p.slice(1));
        else if (near(end, p[p.length - 1])) line = line.concat(p.slice(0, -1).reverse());
        else if (near(start, p[p.length - 1])) line = p.slice(0, -1).concat(line);
        else if (near(start, p[0])) line = p.slice(1).reverse().concat(line);
        else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    out.push(line);
  }
  return out;
}

export interface Track { pts: [number, number][]; at: number[]; length: number; seed: number; /** The ground's height at each point (3D terrain), none = 0. */ z?: number[] }
/** A line with its cumulative lengths. */
export function track(pts: [number, number][], seed: number, z?: number[]): Track {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, length: at[at.length - 1], seed, z };
}

/** The point `s` metres along a track, `side` metres to the right of it (dir 1: along the line, -1: against), and the
 *  heading of travel (radians from +x), and the ground's height there. */
export function pointAlong(t: Track, s: number, side = 0, dir: 1 | -1 = 1): { x: number; y: number; z: number; heading: number } {
  const d = dir === 1 ? s : t.length - s;
  let j = 1;
  while (j < t.at.length - 1 && t.at[j] < d) j++;
  const [ax, ay] = t.pts[j - 1], [bx, by] = t.pts[j];
  const seg = Math.max(1e-6, t.at[j] - t.at[j - 1]), u = Math.min(1, Math.max(0, (d - t.at[j - 1]) / seg));
  const dx = ((bx - ax) / seg) * dir, dy = ((by - ay) / seg) * dir;
  const z = t.z ? (t.z[j - 1] ?? 0) + ((t.z[j] ?? 0) - (t.z[j - 1] ?? 0)) * u : 0;
  return { x: ax + (bx - ax) * u + dy * side, y: ay + (by - ay) * u - dx * side, z, heading: Math.atan2(dy, dx) };
}

/** The vehicles on a track at time `t`: one per `every` metres (at least one on a track longer than `every` / 2),
 *  each shifted by its seed (uneven headways) and moving at `speed` x (0.85..1.15 by its seed) m/s, wrapping round.
 *  A vehicle `length` metres long is left out within `length` of the ends, so it never hangs past the line. Returns
 *  the distances of the vehicles' centres along the line. */
export function vehiclesOn(length: number, every: number, speed: number, t: number, seed: number, vlen: number): number[] {
  if (every <= 0 || length < vlen * 3) return [];
  const n = Math.max(length > every / 2 ? 1 : 0, Math.round(length / every));
  const out: number[] = [];
  const v = speed * (0.85 + 0.3 * hash2(seed, 1.7));
  for (let i = 0; i < n; i++) {
    const s0 = (i + 0.6 * (hash2(seed * 31 + i, 4.1) - 0.5)) * (length / n);
    const s = (((s0 + t * v) % length) + length) % length;
    if (s < vlen || s > length - vlen) continue;
    out.push(s);
  }
  return out;
}

export const transitNote = (lang: 'en' | 'ro') => lang === 'ro'
  ? 'Tramvaiele, autobuzele, bicicliștii și oamenii sunt ilustrativi; liniile de tramvai, străzile și pistele de biciclete sunt din OpenStreetMap.'
  : 'Transit and people are illustrative; tram lines, streets and cycleways from OpenStreetMap.';
