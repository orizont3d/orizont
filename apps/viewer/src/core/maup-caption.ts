// The honest caption, written from the sensitivity table (the headline at three sizes and at shifted grids), never
// typed by hand. The table is the output of pipeline/verify/zi20/maup_sensitivity.py (or the manifest series the
// pipeline step will carry). The rule behind the wording: say the figure that does not move (residents within 10
// minutes), the figure that moves with the SIZE (residents described wrongly by their cell), and how far a shifted
// grid moves that figure, so the reader sees the size effect against the noise of the grid's placement. Pure.
import type { Lang } from './types';

export interface SizeRun { cells: number; walk_pct: number; mislabelled_pct: number; peak_density_km2: number }
export interface SizeSens {
  areaKm2: number;
  /** The grid at its first origin and the one shifted onto the vertices, then the min and max over the evenly spread origins. */
  a: SizeRun; b: SizeRun;
  mislabelled: { min: number; max: number };
  peak: { min: number; max: number };
}

/** The sizes from the verify script's JSON (`sizes`), finest first; null when a size or a number is missing. */
export function sizesFromJson(j: unknown): SizeSens[] | null {
  const sizes = (j as { sizes?: Record<string, any> } | null)?.sizes;
  if (!sizes) return null;
  const out: SizeSens[] = [];
  for (const k of ['9', '8', '7']) {
    const s = sizes[k];
    const ok = (r: any) => r && [r.cells, r.walk_pct, r.mislabelled_pct, r.peak_density_km2].every((v) => typeof v === 'number' && Number.isFinite(v));
    const sp = s?.sixteen_origins;
    if (!s || typeof s.area_km2 !== 'number' || !ok(s.origin_a) || !ok(s.origin_b_vertex_shift) || !sp?.mislabelled_pct || !sp?.peak_density_km2) return null;
    out.push({ areaKm2: s.area_km2, a: s.origin_a, b: s.origin_b_vertex_shift, mislabelled: sp.mislabelled_pct, peak: sp.peak_density_km2 });
  }
  return out;
}

const num = (n: number, lang: Lang, d = 1) => n.toFixed(d).replace('.', lang === 'ro' ? ',' : '.');

/** The sensitivity as text rows for the accessible table: size, the headline at both origins, the range over all origins. */
export function sensitivityRows(s: SizeSens[], lang: Lang): string[] {
  return s.map((r) => lang === 'ro'
    ? `${num(r.areaKm2, lang, 2)} km2: ${num(r.a.mislabelled_pct, lang)} % și ${num(r.b.mislabelled_pct, lang)} % dintre locuitori descriși greșit (două origini ale grilei); între ${num(r.mislabelled.min, lang)} % și ${num(r.mislabelled.max, lang)} % pe 16 origini`
    : `${num(r.areaKm2, lang, 2)} km2: ${num(r.a.mislabelled_pct, lang)}% and ${num(r.b.mislabelled_pct, lang)}% of residents described wrongly (two grid origins); between ${num(r.mislabelled.min, lang)}% and ${num(r.mislabelled.max, lang)}% over 16 origins`);
}

/** The caption: the share that does not move, the one that moves with the size, and the grid-placement band. Null when
 *  the table is incomplete (null over wrong). The size effect is called larger than the placement band only when the
 *  finest-to-coarsest change exceeds the widest band; otherwise the sentence does not claim it. */
export function maupCaption(s: SizeSens[] | null, lang: Lang): string | null {
  if (!s || s.length < 2) return null;
  const fine = s[0], coarse = s[s.length - 1];
  const walk = coarse.a.walk_pct;
  const band = Math.max(...s.map((r) => r.mislabelled.max - r.mislabelled.min));
  const lo = Math.min(...s.map((r) => r.mislabelled.min)), hi = Math.max(...s.map((r) => r.mislabelled.max));
  const grow = coarse.a.mislabelled_pct - fine.a.mislabelled_pct;
  const sizeLarger = grow > band;
  const peakGap = Math.max(...s.map((r) => r.peak.max / r.peak.min));
  if (lang === 'ro') {
    return `${num(walk, lang)} % dintre locuitori sunt la 10 minute pe jos de un parc, indiferent de mărimea celulei. Ce se schimbă este descrierea: pe celule de ${num(fine.areaKm2, lang, 2)} km2, ${num(fine.a.mislabelled_pct, lang)} % dintre locuitori sunt descriși greșit de celula lor; pe celule de ${num(coarse.areaKm2, lang, 1)} km2, ${num(coarse.a.mislabelled_pct, lang)} %. Mutarea grilei schimbă această cifră cu cel mult ${num(band, lang)} puncte procentuale (între ${num(lo, lang)} % și ${num(hi, lang)} %), ${sizeLarger ? 'deci diferența dintre mărimi e mai mare decât zgomotul așezării grilei' : 'deci diferența dintre mărimi nu depășește zgomotul așezării grilei'}. Densitatea maximă se schimbă până la ${num(peakGap, lang)} ori numai din deplasarea grilei.`;
  }
  return `${num(walk, lang)}% of residents are within 10 minutes' walk of a park, whatever the cell size. What changes is the description: on cells of ${num(fine.areaKm2, lang, 2)} km2, ${num(fine.a.mislabelled_pct, lang)}% of residents are described wrongly by their cell; on cells of ${num(coarse.areaKm2, lang, 1)} km2, ${num(coarse.a.mislabelled_pct, lang)}%. Shifting the grid moves that figure by at most ${num(band, lang)} percentage points (between ${num(lo, lang)}% and ${num(hi, lang)}%), so ${sizeLarger ? 'the difference between sizes is larger than the noise of where the grid starts' : 'the difference between sizes does not exceed the noise of where the grid starts'}. The peak density alone moves by up to ${num(peakGap, lang)} times when the grid is shifted.`;
}
