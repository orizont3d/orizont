// The clip says its scales in a small line in the top-right corner, beside the
// timecode: how much time one second of the epochs' run stands for (an average: each epoch's share of the run follows
// its hectares) and, on a 3D relief, by how much the heights are exaggerated. Pure text here; the overlay draws it.
import type { EpochSlot } from './hectare-rise';
import type { Lang } from './types';

/** "1 s ≈ 4 years" while the run of epochs is on (`u` seconds into the step), null outside it or without a run. */
export function runScale(schedule: EpochSlot[], look: { seconds: number; from: number }, u: number, lang: Lang): string | null {
  const timed = schedule.filter((x) => Number.isFinite(x.start));
  if (!timed.length || !(look.seconds > 0)) return null;
  const first = Math.min(...timed.map((x) => x.start)), last = Math.max(...timed.map((x) => x.start + x.length));
  if (u < first || u > last) return null;
  // The epoch (or group) running now, its own years
  // over its own seconds, so the line is right at every moment.
  const now = timed.filter((x) => x.start <= u).sort((a, b) => b.start - a.start)[0];
  if (!now || !(now.length > 0)) return null;
  const prev = schedule.filter((x) => x.epoch < now.epoch).map((x) => x.epoch);
  const from = prev.length ? Math.max(...prev) : look.from > 0 ? look.from : now.epoch;
  const years = now.epoch - from;
  if (!(years > 0)) return null;
  const n = Math.max(1, Math.round(years / now.length));
  return lang === 'ro' ? `1 s ≈ ${n} ${n === 1 ? 'an' : 'ani'}` : `1 s ≈ ${n} ${n === 1 ? 'year' : 'years'}`;
}

/** The density relief's scale on screen, "100 m ≈ 140 places / km²" (to 10), from its height at the
 *  densest point and that point's density. */
export function densityScale(maxPerKm2: number | undefined, heightM: number | undefined, lang: Lang): string | null {
  if (!(maxPerKm2! > 0) || !(heightM! > 0)) return null;
  const v = Math.round((maxPerKm2! * 100) / heightM! / 10) * 10;
  return lang === 'ro' ? `100 m ≈ ${v} locuri / km²` : `100 m ≈ ${v} places / km²`;
}

/** "relief ×1.5" (RO "relief ×1,5") for a 3D relief exaggerated by `ex` (none under 1.05 or without terrain). */
export function reliefScale(ex: number | undefined, lang: Lang): string | null {
  if (!ex || Math.abs(ex - 1) < 0.05) return null;
  const v = ex.toFixed(1);
  return lang === 'ro' ? `relief ×${v.replace('.', ',')}` : `relief ×${v}`;
}
