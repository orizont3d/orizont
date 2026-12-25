// The numbers come from pipeline/sources/park_access_h3.py through the manifest (`park-access` entry); nothing here is
// typed by hand. Pure: no map, no DOM.
//
// What the cells say and what they do not. The share of residents within 10 minutes is counted on the people (the 100 m
// GHS-POP cells), so it is the same at every cell size; what changes with the size is the VERDICT a cell gives (mostly
// served, mixed, mostly not), the residents that verdict gets wrong, and the peak density. GHS-POP is a model and
// underestimates fast-growing places such as Floresti (outside the city line); the walk has no slopes.
import type { Lang } from './types';

export const RESOLUTIONS = [7, 8, 9] as const;
export type Res = (typeof RESOLUTIONS)[number];
/** The average area of an H3 cell, km2 (the same table as the pipeline). */
export const AREA_KM2: Record<Res, number> = { 7: 5.161293, 8: 0.737327, 9: 0.105332 };
/** The class cuts, percent of a cell's residents within 10 minutes: below the first, mostly not served; from the second, mostly served. */
export const BINS = [25, 75] as const;
/** Okabe-Ito, safe for the three color-vision types: vermilion (not served), yellow (mixed), blue (served). */
export const CLASS_COLORS = ['#D55E00', '#F0E442', '#0072B2'] as const;
/** A density that reaches the full height, per km2, the same in every size: the height is the density, never the total. */
export const HEIGHT_FULL_DENSITY = 40000;
export const HEIGHT_FULL_M = 600;

export interface ParkCell { id: string; res: number; pop: number; walk_pct: number | null; line_pct: number | null; mean_min: number | null; cls: number | null; density_km2: number | null }

/** The class of a share (the pipeline's cell_class); null for a cell without people (null over wrong). */
export function classOf(sharePct: number | null | undefined): 0 | 1 | 2 | null {
  if (sharePct == null || !Number.isFinite(sharePct)) return null;
  return sharePct < BINS[0] ? 0 : sharePct < BINS[1] ? 1 : 2;
}

export const CLASS_LABEL: Record<Lang, [string, string, string]> = {
  en: ['mostly not served', 'mixed', 'mostly served'],
  ro: ['în mare parte neservite', 'mixte', 'în mare parte servite'],
};

/** The cells of one size, populated ones only. */
export function cellsAt(cells: ParkCell[], res: number): ParkCell[] {
  return cells.filter((c) => c.res === res && c.pop > 0);
}

/** How many cells fall in each class (the legend's counts) and the residents living in them. */
export function classCounts(cells: ParkCell[], res: number): { cls: 0 | 1 | 2; cells: number; residents: number }[] {
  const out = ([0, 1, 2] as const).map((cls) => ({ cls, cells: 0, residents: 0 }));
  for (const c of cellsAt(cells, res)) {
    const k = c.cls ?? classOf(c.walk_pct);
    if (k == null) continue;
    out[k].cells += 1;
    out[k].residents += c.pop;
  }
  return out;
}

/** The legend of a size: the three classes with their cuts and, given the cells, their counts (null = the static key), then the height rule, which says the density is in km2 and the same in every size. */
export function legendItems(cells: ParkCell[] | null, res: Res, lang: Lang, fmt: (n: number) => string = (n) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')): { label: string; color: string }[] {
  const counts = classCounts(cells ?? [], res);
  const cuts = [`< ${BINS[0]} %`, `${BINS[0]}-${BINS[1]} %`, `>= ${BINS[1]} %`];
  const classes = counts.map((c) => ({
    label: lang === 'ro'
      ? `${CLASS_LABEL.ro[c.cls]} (${cuts[c.cls]} dintre locuitori la cel mult 10 minute pe jos de un parc)${cells ? `: ${fmt(c.cells)} celule` : ''}`
      : `${CLASS_LABEL.en[c.cls]} (${cuts[c.cls]} of residents within 10 minutes' walk of a park)${cells ? `: ${fmt(c.cells)} cells` : ''}`,
    color: CLASS_COLORS[c.cls],
  }));
  const area = AREA_KM2[res];
  const rule = lang === 'ro'
    ? `celula de ~${area.toFixed(2).replace('.', ',')} km2; înălțimea = locuitori pe km2 (${fmt(HEIGHT_FULL_DENSITY)} = ${HEIGHT_FULL_M} m, aceeași scară la toate mărimile)`
    : `cell of ~${area.toFixed(2)} km2; height = residents per km2 (${fmt(HEIGHT_FULL_DENSITY)} = ${HEIGHT_FULL_M} m, the same scale at every size)`;
  return [...classes, { label: rule, color: '#8a8f98' }];
}

/** The height of a cell in metres from its density, linear (the value, not its root), clipped at the full height; null without a density. */
export function heightM(density: number | null | undefined): number | null {
  if (density == null || !Number.isFinite(density) || density < 0) return null;
  return (Math.min(density, HEIGHT_FULL_DENSITY) / HEIGHT_FULL_DENSITY) * HEIGHT_FULL_M;
}

export interface MaupRow { res: Res; areaKm2: number; cells: number | null; notServedPct: number | null; mislabelledPct: number | null; peakDensity: number | null }

/** The three sizes as rows, coarse to fine, from the manifest's `park-access` stats; a missing figure stays null. */
export function maupRows(stats: Record<string, unknown> | null | undefined): MaupRow[] {
  const num = (k: string): number | null => { const v = stats?.[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
  return RESOLUTIONS.map((r) => ({ res: r, areaKm2: AREA_KM2[r], cells: num(`r${r}_cells`), notServedPct: num(`r${r}_not_served_pct`), mislabelledPct: num(`r${r}_mislabelled_pct`), peakDensity: num(`r${r}_peak_density`) }));
}

/** The one sentence that says what the size does, from the rows (the coarsest and the finest). Null when a figure is missing. */
export function maupSentence(rows: MaupRow[], lang: Lang, fmt: (n: number) => string = (n) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')): string | null {
  const coarse = rows[0], fine = rows[rows.length - 1];
  if (!coarse || !fine || coarse.mislabelledPct == null || fine.mislabelledPct == null || coarse.peakDensity == null || fine.peakDensity == null) return null;
  return lang === 'ro'
    ? `Aceiași oameni, aceleași parcuri: pe celule de ${coarse.areaKm2.toFixed(1).replace('.', ',')} km2, ${coarse.mislabelledPct} % dintre locuitori sunt descriși greșit de celula lor; pe celule de ${fine.areaKm2.toFixed(2).replace('.', ',')} km2, ${fine.mislabelledPct} %. Densitatea maximă: ${fmt(coarse.peakDensity)} față de ${fmt(fine.peakDensity)} pe km2.`
    : `The same people, the same parks: on cells of ${coarse.areaKm2.toFixed(1)} km2, ${coarse.mislabelledPct}% of residents are described wrongly by their cell; on cells of ${fine.areaKm2.toFixed(2)} km2, ${fine.mislabelledPct}%. Peak density: ${fmt(coarse.peakDensity)} against ${fmt(fine.peakDensity)} per km2.`;
}

/** What the straight-line circle gets wrong against the walk, from the manifest: the residents the circle counts as served and the walk does not. */
export function circleSentence(stats: Record<string, unknown> | null | undefined, lang: Lang): string | null {
  const walk = stats?.walk_pct, line = stats?.line_pct, over = stats?.line_only_pct, m = stats?.line_m, t = stats?.limit_min;
  if (![walk, line, over, m, t].every((v) => typeof v === 'number')) return null;
  return lang === 'ro'
    ? `Cercul de ${m} m spune ${line} % servite; mersul pe străzi, ${walk} %. ${over} % dintre locuitori sunt în cerc, dar la peste ${t} minute pe jos.`
    : `The ${m} m circle says ${line}% served; walking the streets, ${walk}%. ${over}% of residents are inside the circle but more than ${t} minutes away on foot.`;
}

/** The caveat of the people layer, always said beside the cells (a model, and the census witness when the manifest has it). */
export function populationCaveat(stats: Record<string, unknown> | null | undefined, lang: Lang): string {
  const vs = stats?.vs_census_pct;
  const witness = typeof vs === 'number'
    ? (lang === 'ro' ? ` În oraș, modelul dă cu ${Math.abs(vs)} % ${vs >= 0 ? 'mai mulți' : 'mai puțini'} locuitori decât recensământul din 2021.` : ` In the city the model puts ${Math.abs(vs)}% ${vs >= 0 ? 'more' : 'fewer'} residents than the 2021 census counted.`)
    : '';
  return lang === 'ro'
    ? `Locuitorii sunt estimați (JRC GHS-POP, celule de 100 m), nu numărați; modelul subestimează locurile cu creștere rapidă, ca Florești, aflat în afara limitei orașului.${witness}`
    : `Residents are estimated (JRC GHS-POP, 100 m cells), not counted; the model underestimates fast-growing places such as Floresti, outside the city line.${witness}`;
}
