// Sound as waves: over the city, a translucent vertical wave along each street of the noise layer, as tall as its
// estimated dB and coloured from blue (quiet) to red-magenta (loud), with a holographic look. The values are the
// layer's own estimate from the road classes (level A, said so); at night the roads' waves fall with the hourly
// traffic model of the cars (core/roads.ts): a level moves with 10 log10 of the flow, so a road at a tenth of its
// daytime traffic is 10 dB quieter. Rail and runways keep their value (no hourly model for them, said so).
import { trafficShare } from '../three/roads';

export interface NoiseWavesLook { enabled: boolean; base: number; metresPerDb: number; opacity: number; night: boolean; scanSpeed: number }
export const NOISE_WAVES: NoiseWavesLook = { enabled: false, base: 40, metresPerDb: 2.5, opacity: 0.55, night: true, scanSpeed: 0.12 };

/** The classes whose noise follows the traffic of the hour (the road classes of pipeline/sources/noise_osm.py). */
export const TRAFFIC_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian'];

/** The mean traffic share of the day (7-19 h), the reference the layer's dB stand for. */
export const DAY_SHARE = (() => { let s = 0; for (let h = 7; h < 19; h += 0.25) s += trafficShare(h); return s / 48; })();

/** The change in dB at a local hour for a traffic class: 10 log10 of the hour's flow over the day's mean (0 by day). */
export function hourShift(hour: number): number {
  return Math.round(10 * Math.log10(trafficShare(hour) / DAY_SHARE) * 10) / 10;
}

/** The level a wave shows: the layer's dB, moved by the hour for a road (never under the quiet floor). */
export function waveDb(db: number, cls: string, hour: number | null, look: Pick<NoiseWavesLook, 'night' | 'base'>): number {
  if (hour === null || !look.night || !TRAFFIC_CLASSES.includes(cls)) return db;
  return Math.max(look.base, Math.min(db, db + hourShift(hour)));
}

/** The wave's height in metres: nothing at or below the quiet floor, `metresPerDb` per dB above it. */
export const waveHeight = (db: number, look: Pick<NoiseWavesLook, 'base' | 'metresPerDb'>) => Math.max(0, db - look.base) * look.metresPerDb;

/** The colour ramp, blue (quiet) to red-magenta (loud), at the noise layer's stops (45 .. 80 dB). */
export const WAVE_STOPS: [number, string][] = [[45, '#2f6bff'], [55, '#3fb6ff'], [62, '#9b6bff'], [67, '#d24bd8'], [72, '#ff3d8b'], [80, '#ff2a4d']];
export function waveColour(db: number): [number, number, number] {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  if (db <= WAVE_STOPS[0][0]) return rgb(WAVE_STOPS[0][1]);
  for (let i = 1; i < WAVE_STOPS.length; i++) {
    const [d1, c1] = WAVE_STOPS[i], [d0, c0] = WAVE_STOPS[i - 1];
    if (db <= d1) { const k = (db - d0) / (d1 - d0), a = rgb(c0), b = rgb(c1); return [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k) as [number, number, number]; }
  }
  return rgb(WAVE_STOPS[WAVE_STOPS.length - 1][1]);
}

/** Vertical quads along the lines (local metres): per vertex the ground point, 0 (foot) or 1 (crest), the distance
 *  along, the horizontal normal and the line's dB and class flag (1 = follows the traffic). */
export interface WaveLine { coords: [number, number][]; db: number; traffic: boolean }
export function buildWaves(lines: WaveLine[]) {
  const pos: number[] = [], top: number[] = [], along: number[] = [], nrm: number[] = [], db: number[] = [], traffic: number[] = [];
  for (const l of lines) {
    let u = 0;
    for (let i = 0; i < l.coords.length - 1; i++) {
      const [x0, y0] = l.coords[i], [x1, y1] = l.coords[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.5) continue;
      const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      for (const [x, y, t, a] of [[x0, y0, 0, u], [x1, y1, 0, u + len], [x1, y1, 1, u + len], [x0, y0, 0, u], [x1, y1, 1, u + len], [x0, y0, 1, u]] as const) {
        pos.push(x, y, 0); top.push(t); along.push(a); nrm.push(nx, ny); db.push(l.db); traffic.push(l.traffic ? 1 : 0);
      }
      u += len;
    }
  }
  return { positions: new Float32Array(pos), top: new Float32Array(top), along: new Float32Array(along), normals: new Float32Array(nrm), db: new Float32Array(db), traffic: new Float32Array(traffic), count: pos.length / 3 };
}
