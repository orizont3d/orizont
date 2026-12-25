import type { Lang } from './types';

export type SplatFormat = 'spz' | 'splat' | 'ply' | 'ksplat';

export interface SplatEntry {
  id: string;
  name: Record<Lang, string>;
  lon: number;
  lat: number;
  /** The splat file, relative to the data host (data/<place>/splats/<id>.spz). */
  url: string;
  work?: { author: string; authorDied?: number };
  /** A written permission, when the work is not yet in the public domain. */
  permission?: string;
  captured: string;
  /** How the capture sits on the map: which axis is up, its heading (degrees, clockwise from north), scale, and an
   *  offset in metres east, north, up from the anchor. */
  pose?: { up?: UpAxis; heading?: number; scale?: number; offset?: [number, number, number] };
}

export function splatFormat(url: string): SplatFormat | null {
  const m = /\.(spz|splat|ply|ksplat)$/i.exec(url.split(/[?#]/)[0]);
  return m ? (m[1].toLowerCase() as SplatFormat) : null;
}

/** Copyright runs 70 years after the author's death, to the end of that year. */
export const publicDomainYear = (died: number) => died + 71;

export function splatAllowed(e: { authorDied?: number; permission?: string }, at: Date): boolean {
  if (e.permission) return true;
  return e.authorDied !== undefined && at.getUTCFullYear() >= publicDomainYear(e.authorDied);
}

/** The splats to keep loaded: from zoom 15, inside the view, the nearest to the centre first, at most `max` (a splat
 *  is tens of megabytes on the GPU). */
export function splatsToLoad(entries: { id: string; lon: number; lat: number }[], bounds: [number, number, number, number], centre: [number, number], zoom: number, max: number): string[] {
  if (zoom < 15) return [];
  const [w, s, e, n] = bounds;
  const k = Math.cos((centre[1] * Math.PI) / 180);
  return entries
    .filter((x) => x.lon >= w && x.lon <= e && x.lat >= s && x.lat <= n)
    .map((x) => ({ id: x.id, d: ((x.lon - centre[0]) * k) ** 2 + (x.lat - centre[1]) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map((x) => x.id);
}

/** Which axis of the capture points up: trainers mostly write COLMAP frames, with y down ('-y'). */
export type UpAxis = 'z' | 'y' | '-y';

/** A capture's point in east, north, up metres (before heading, scale and offset). */
export function upright(up: UpAxis, p: [number, number, number]): [number, number, number] {
  if (up === '-y') return [p[0], p[2], -p[1]];
  if (up === 'y') return [p[0], -p[2], p[1]];
  return [p[0], p[1], p[2]];
}

/** Back-to-front order of splats by their depth (a 16-bit counting sort: fast enough to run as the camera moves). */
export function backToFront(depths: Float32Array, out: Uint32Array = new Uint32Array(depths.length)): Uint32Array {
  const n = depths.length;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const d = depths[i]; if (d < lo) lo = d; if (d > hi) hi = d; }
  const BINS = 65536;
  const k = hi > lo ? (BINS - 1) / (hi - lo) : 0;
  const keys = new Uint16Array(n);
  const counts = new Uint32Array(BINS);
  // Far first: the bin counts down from the largest depth.
  for (let i = 0; i < n; i++) { const b = BINS - 1 - Math.floor((depths[i] - lo) * k); keys[i] = b; counts[b]++; }
  for (let b = 1; b < BINS; b++) counts[b] += counts[b - 1];
  for (let i = n - 1; i >= 0; i--) out[--counts[keys[i]]] = i;
  return out;
}

/** A capture from any web address, dropped on the map by the link (`splat=<url>&at=<lng>,<lat>[&up=z]`): to try a
 *  file hosted elsewhere before it is published. Shown as a preview; its licence is the host's, not ours. */
export function splatFromQuery(search: string): SplatEntry | null {
  const q = new URLSearchParams(search);
  const url = q.get('splat');
  const at = q.get('at')?.split(',').map(Number);
  if (!url || !splatFormat(url) || !/^https?:\/\//.test(url) || !at || at.length !== 2 || !at.every(Number.isFinite)) return null;
  const up = q.get('up');
  return {
    id: 'link-preview', name: { ro: 'Previzualizare din link', en: 'Preview from the link' }, lon: at[0], lat: at[1], url, captured: '',
    pose: { up: up === 'z' || up === 'y' || up === '-y' ? up : '-y' },
  };
}
