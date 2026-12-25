// The place seen from Landsat at a few epochs (pipeline/landsat/epochs.py: one clear summer acquisition per epoch, 30
// m, the same stretch for all), shown one after the other on the step, each cross-fading into the next, the year's
// label with it; on the clip's clock (Play and the export). Pure here; map/satellite-epochs.ts draws it. The years are
// the manifest's (the acquisitions' own), never a target year.
import type { Story } from './stories';

export interface SatelliteLook {
  enabled: boolean;
  /** The epochs shown, by year (the manifest's); none = every epoch of the manifest, oldest first. */
  years?: number[];
  /** Seconds of each cross-fade. */
  fade?: number;
  /** The image's opacity over the map. */
  opacity?: number;
}
export const SATELLITE: SatelliteLook = { enabled: false, fade: 0.8, opacity: 1 };

export interface Epoch { year: number; date?: string; file: string; corners?: [number, number][] }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The label of an epoch: "Landsat · 1986"; the last one shown also gives the resolution ("Landsat · 2025 · 30 m"). */
export const epochLabel = (year: number, last: boolean) => `Landsat · ${year}${last ? ' · 30 m' : ''}`;

/** Each epoch's opacity `t` seconds into the clip and the label of the one in front; null on a step without
 *  `fx.satellite` or with no epoch in the manifest. The step's time is shared equally; epoch i fades in over `fade`
 *  seconds at the start of its share (the first is there from the step's start) and stays under the next. */
export function satelliteAt(s: Pick<Story, 'steps'>, t: number, epochs: Epoch[]): { layers: { year: number; file: string; corners: [number, number][]; opacity: number }[]; label: string } | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { satellite?: SatelliteLook } | undefined)?.satellite;
      if (!f?.enabled) return null;
      const list = (f.years?.length ? f.years.map((y) => epochs.find((e) => e.year === y)).filter((e): e is Epoch => !!e) : [...epochs].sort((a, b) => a.year - b.year)).filter((e) => e.corners?.length === 4);
      if (!list.length) return null;
      const u = Math.max(0, t - start), share = st.duration / list.length, fade = Math.min(f.fade ?? SATELLITE.fade!, share * 0.8);
      const op = f.opacity ?? 1;
      const layers = list.map((e, i) => ({ year: e.year, file: e.file, corners: e.corners!, opacity: op * (i === 0 ? 1 : smooth((u - i * share) / Math.max(0.01, fade))) }));
      let front = 0;
      for (let i = 0; i < layers.length; i++) if (layers[i].opacity >= 0.5 * op) front = i;
      return { layers, label: epochLabel(list[front].year, front === list.length - 1) };
    }
    start += st.duration;
  }
  return null;
}

let current: ReturnType<typeof satelliteAt> = null;
let listener: ((r: ReturnType<typeof satelliteAt>) => void) | null = null;
/** The epochs at this frame (quantised to 1/32, so an unchanged frame does not repaint). */
export function setSatellite(r: ReturnType<typeof satelliteAt>) {
  const q = r && { ...r, layers: r.layers.map((l) => ({ ...l, opacity: Math.round(l.opacity * 32) / 32 })) };
  if (JSON.stringify(q) === JSON.stringify(current)) return;
  current = q; listener?.(q);
}
export function onSatellite(fn: ((r: ReturnType<typeof satelliteAt>) => void) | null) { listener = fn; if (fn) fn(current); }
