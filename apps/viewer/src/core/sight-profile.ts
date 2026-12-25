import { SIGHT, lineOfSight, metresOf, terrarium, type SightResult } from './line-of-sight';
import type { Series } from '@orizont3d/data/manifest';
import type { Place } from './types';

export interface SightProfile { result: SightResult; /** Every 15 m from the eye, the target last: km. */ km: number[]; /** The ground less the curvature's drop, m. */ ground: number[]; /** The line of sight, m. */ sight: number[] }

/** The section along the line, sampled as lineOfSight samples it (every SIGHT.step m, the target's own point last). */
export function sightProfile(heightAt: (lng: number, lat: number) => number, from: [number, number], eye: number, to: [number, number], target: number): SightProfile {
  const result = lineOfSight(heightAt, from, eye, to, target);
  const [tx, ty] = metresOf(to[0], to[1], from[0], from[1]), dist = Math.hypot(tx, ty);
  const drop = (d: number) => (SIGHT.curvature * d * d) / (2 * SIGHT.earthR);
  const oz = heightAt(from[0], from[1]) + eye, top = heightAt(to[0], to[1]) + target - drop(dist);
  const ds = [...Array.from({ length: Math.floor(dist / SIGHT.step) + 1 }, (_, i) => i * SIGHT.step), dist].filter((d, i, a) => i === 0 || d > a[i - 1] + 1e-6);
  const km: number[] = [], ground: number[] = [], sight: number[] = [];
  for (const d of ds) {
    const f = d / dist;
    km.push(Math.round(d) / 1000);
    ground.push(Math.round((heightAt(from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f) - drop(d)) * 10) / 10);
    sight.push(Math.round((oz + ((top - oz) * d) / dist) * 10) / 10);
  }
  return { result, km, ground, sight };
}

/** The ground at (lng, lat) from Terrarium tiles (`url` with {z}/{x}/{y}) at zoom z, bilinear; `load` fetches every tile
 *  the segment from a to b crosses (and one around), then reads synchronously. */
const tileCache = new Map<string, Promise<Float32Array | null>>();
export function groundReader(url: string, z: number) {
  const tiles = tileCache;
  const tileOf = (x: number, y: number) => {
    const key = `${url}|${z}|${x}/${y}`;
    if (!tiles.has(key)) tiles.set(key, fetch(url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))).then((r) => (r.ok ? r.blob() : null)).then(async (b) => {
      if (!b) return null;
      const img = await createImageBitmap(b), c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data, out = new Float32Array(img.width * img.height);
      for (let i = 0; i < out.length; i++) out[i] = terrarium(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      return out;
    }).catch(() => null));
    return tiles.get(key)!;
  };
  const n = 2 ** z, S = 256;
  const pxOf = (lng: number, lat: number) => { const r = (lat * Math.PI) / 180; return [((lng + 180) / 360) * n * S, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * S]; };
  return async (a: [number, number], b: [number, number]) => {
    const [ax, ay] = pxOf(a[0], a[1]), [bx, by] = pxOf(b[0], b[1]);
    const got = new Map<string, Float32Array | null>(), want: [number, number][] = [];
    for (let x = Math.floor(Math.min(ax, bx) / S) - 1; x <= Math.floor(Math.max(ax, bx) / S) + 1; x++) for (let y = Math.floor(Math.min(ay, by) / S) - 1; y <= Math.floor(Math.max(ay, by) / S) + 1; y++) want.push([x, y]);
    (await Promise.all(want.map(([x, y]) => tileOf(x, y)))).forEach((t, i) => got.set(`${want[i][0]}/${want[i][1]}`, t));
    const at = (px: number, py: number) => { const t = got.get(`${Math.floor(px / S)}/${Math.floor(py / S)}`); return t ? t[(Math.floor(py) % S) * S + (Math.floor(px) % S)] : NaN; };
    return (lng: number, lat: number) => {
      const [px, py] = pxOf(lng, lat), x0 = Math.floor(px - 0.5), y0 = Math.floor(py - 0.5), fx = px - 0.5 - x0, fy = py - 0.5 - y0;
      return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    };
  };
}

type Probe = { id: string; lon: number; lat: number; height: number; name?: Record<'ro' | 'en', string> };
const runs = new Map<string, Promise<SightProfile | null>>();
/** The section from the place's first viewpoint to its probe `probe`, once per place, probe and zoom (the map's line
 *  and the clip's chart read the same promise). */
export function computeSight(place: Place, probe: string, zoom = 12): Promise<SightProfile | null> {
  const vp = place.viewpoints?.[0], p = (vp as { probes?: Probe[] } | undefined)?.probes?.find((x) => x.id === probe), terrain = place.sources.terrain;
  if (!vp || !p || terrain?.kind !== 'raster-dem') return Promise.resolve(null);
  const key = `${place.id}|${probe}|${zoom}|${vp.lon},${vp.lat},${vp.height}|${p.lon},${p.lat},${p.height}`;
  if (!runs.has(key)) {
    const from: [number, number] = [vp.lon, vp.lat], to: [number, number] = [p.lon, p.lat];
    runs.set(key, groundReader(terrain.url, zoom)(from, to).then((h) => sightProfile(h, from, vp.height, to, p.height)).catch(() => null));
  }
  return runs.get(key)!;
}

/** The section as a step chart's series (the 'profile' form, the line of sight as its second line). */
export function sightSeries(probe: string, s: SightProfile): Series {
  return {
    id: probe, kind: 'profile', form: 'profile', unit: 'm', x: s.km, values: s.ground, values2: s.sight,
    label: { en: 'Bare ground from the belvedere to West City Tower, and the line of sight', ro: 'Pământ gol de pe belvedere la West City Tower, și linia privirii' },
    // The line's colour named here, the step's chart standing where a key would (the card takes the top in 4:5 and 1:1).
    label2: { en: 'the line of sight (the cyan scan)', ro: 'linia privirii (scanul cyan)' },
    note: { en: 'bare ground · Terrain Tiles · the curvature included', ro: 'pământ gol · Terrain Tiles · cu curbura Pământului' },
  };
}

/** The layer the clip's charts read the computed sections from (`chart: "sight.<probe>"`). */
export const SIGHT_LAYER = 'sight';
