// The ENVIRONMENT petitions of Cluj-Napoca on Declic as circles, their AREA the signatures. First on the map, held
// there: all 55 local petitions, the environment ones in their subtheme's green, the others in one translucent gray
// under them; the ones with a clear place at their places, the ones without gathered in one group near the city, so
// the difference shows. Then the gray ones fade and the environment ones fly into ONE hierarchical pack: the outer
// circle, in it one circle per SUBTHEME (grouped by hand from the petition title in the pipeline: trees and forests,
// lakes and riverbanks, waste, other), in each its petitions. Only numbers and sizes: no titles, no text from the
// petitions. The packing, the enclosing circle and the easing are those of the neighborhoods' pack
// (core/green-districts.ts); ui/clip-overlay/petition-pack-draw.ts draws it. The rows come from the manifest
// (`petitions.stats.pack`: [signatures, subtheme index, lng, lat, short name en, short name ro], the place null when
// there is none, the names null on a small petition; the names written by hand in places/<place>/declic-locuri.csv)
// and the groups' counts and signatures from `petitions.stats.pack_groups` ([id, petitions, signatures]); pipeline
// step `petitions`. Nothing is typed here.
import { enclosing, ease, packCircles, smooth, type Circle } from './green-districts';
import type { PetitionSubtheme } from './kit-colors';
import type { Story } from './stories';
import type { Lang } from './types';

import { SUBTHEMES } from './petition-labels';
export { OTHER_PETITIONS, SUBTHEME_LABELS, SUBTHEMES } from './petition-labels';
/** One local petition: `group` the index of its subtheme in SUBTHEMES, -1 for a petition not about the environment (on the map only, in gray). */
export interface PetitionRow { sig: number; group: number; lng: number | null; lat: number | null; /** the short name by hand, null on a small petition */ name: Record<Lang, string> | null }
export const isEnv = (r: PetitionRow) => r.group >= 0;
type Stats = Record<string, unknown> | undefined;
const statsOf = (manifest: unknown): Stats => (manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.petitions?.stats;
export function petitionRowsOf(manifest: unknown): PetitionRow[] {
  const raw = statsOf(manifest)?.pack;
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[][]).filter((r) => Array.isArray(r) && typeof r[0] === 'number' && r[0] >= 0 && Number.isInteger(r[1]) && (r[1] as number) >= -1 && (r[1] as number) < SUBTHEMES.length)
    .map((r) => {
      const place = typeof r[2] === 'number' && typeof r[3] === 'number';
      const name = typeof r[4] === 'string' && typeof r[5] === 'string' && r[4] && r[5] ? { en: r[4], ro: r[5] } : null;
      return { sig: r[0] as number, group: r[1] as number, lng: place ? (r[2] as number) : null, lat: place ? (r[3] as number) : null, name };
    });
}
export interface PetitionGroup { id: PetitionSubtheme; n: number; sig: number }
/** The groups' counts and signatures as the pipeline summed them (`pack_groups`), in SUBTHEMES order; a group the manifest does not have is left out. */
export function petitionGroupsOf(manifest: unknown): PetitionGroup[] {
  const raw = statsOf(manifest)?.pack_groups;
  if (!Array.isArray(raw)) return [];
  const by = new Map((raw as unknown[][]).filter((g) => Array.isArray(g) && typeof g[1] === 'number' && typeof g[2] === 'number').map((g) => [String(g[0]), { n: g[1] as number, sig: g[2] as number }]));
  return SUBTHEMES.flatMap((id) => { const g = by.get(id); return g ? [{ id, ...g }] : []; });
}
/** The pack's title and its note, from the manifest: the environment petitions and their signatures; the small ones (no name on their circle) and the threshold. Null where a number is missing. */
export function petitionTotalsOf(manifest: unknown): { n: number; sig: number; smallN: number | null; smallUnder: number | null } | null {
  const st = statsOf(manifest), num = (k: string) => (typeof st?.[k] === 'number' ? (st[k] as number) : null);
  const n = num('env_n'), sig = num('env_signatures');
  return n === null || sig === null ? null : { n, sig, smallN: num('env_small_n'), smallUnder: num('env_small_under') };
}
/** The radius in the layout's units: the area is the signatures (a petition cannot be smaller than one signature). */
export const petitionUnitR = (sig: number) => Math.sqrt(Math.max(1, sig));

/** ONE hierarchical pack: the outer circle holds the environment petitions, in it one circle per subtheme, in each its
 * petitions. */
export interface PetitionLayout {
  rows: PetitionRow[];
  /** Each environment petition's circle (units: sqrt(signatures), the outer circle centered on 0, 0); undefined for a petition not about the environment. */
  pack: (Circle | undefined)[];
  /** One circle per subtheme that has petitions, in SUBTHEMES order (`group` = the index in SUBTHEMES). */
  groups: { group: number; c: Circle }[];
  outer: Circle;
}
const INNER_PAD = 1.6, GROUP_GAP = 0.06, OUTER_PAD = 0.05;
const memo = new WeakMap<object, PetitionLayout>();
export function petitionLayoutOf(rows: PetitionRow[]): PetitionLayout {
  const hit = memo.get(rows); if (hit) return hit;
  const packs = SUBTHEMES.map((_, g) => {
    const idx = rows.map((_, i) => i).filter((i) => rows[i].group === g).sort((a, b) => rows[b].sig - rows[a].sig || a - b);
    if (!idx.length) return null;
    const cs = packCircles(idx.map((i) => petitionUnitR(rows[i].sig)), 0.5), e = enclosing(cs);
    return { g, idx, cs: cs.map((c) => ({ x: c.x - e.x, y: c.y - e.y, r: c.r })), R: e.r + INNER_PAD };
  }).filter((p): p is NonNullable<typeof p> => p !== null);
  const pack: (Circle | undefined)[] = new Array(rows.length).fill(undefined), groups: PetitionLayout['groups'] = [];
  if (!packs.length) { const out = { rows, pack, groups, outer: { x: 0, y: 0, r: 0 } }; memo.set(rows, out); return out; }
  const Rmax = Math.max(...packs.map((p) => p.R)), gc = packCircles(packs.map((p) => p.R), Rmax * GROUP_GAP), e = enclosing(gc);
  packs.forEach((p, k) => {
    const cx = gc[k].x - e.x, cy = gc[k].y - e.y;
    groups.push({ group: p.g, c: { x: cx, y: cy, r: p.R } });
    p.idx.forEach((i, j) => { pack[i] = { x: p.cs[j].x + cx, y: p.cs[j].y + cy, r: p.cs[j].r }; });
  });
  const out: PetitionLayout = { rows, pack, groups, outer: { x: 0, y: 0, r: e.r * (1 + OUTER_PAD) } };
  memo.set(rows, out); return out;
}

/** The step's clock: the circles come in on the map and are held there (1.8 s with their appearance), fly into the pack
 * in 1 s, and the pack stays whole at least 4 s after it lands; 6.8 s in all. */
export const PT = { appear: 0.4, still: 1.4, morph: 1.0, settle: 4.0 };
export const PT_TOTAL = PT.appear + PT.still + PT.morph + PT.settle;
export interface PetitionPhase {
  /** 0 on the map, 1 in the pack */ morph: number;
  /** the circles' opacity (all of them: the ones with a place at their places, the others in their group near the city) */ circles: number;
  /** the map-only marks: the outline and the label of the group with no clear place (they go as the circles fly) */ mapNote: number;
  /** the groups' outlines, labels and the numbers on the circles */ outline: number;
  /** the veil under the pack (the map dimmed) */ veil: number;
  /** the petitions not about the environment (gray, on the map only): they fade out as the flight starts */ gray: number;
}
/** The phase at `u` seconds of the step. Under reduced motion nothing flies: the state is the final one (the pack with its outlines), faded in over 0.3 s. */
export function petitionPhaseAt(u: number, reduced = false, still: number = PT.still): PetitionPhase {
  if (reduced) { const a = smooth(u / 0.3); return { morph: 1, circles: a, mapNote: 0, outline: a, veil: a, gray: 0 }; }
  // A step may hold the map longer (`petitionPack.still`), so the cue about all the petitions is said while they all
  // show
  const t1 = PT.appear + still, t2 = t1 + PT.morph;
  const m = u < t1 ? 0 : u < t2 ? ease((u - t1) / PT.morph) : 1;
  const a = smooth(u / PT.appear);
  return { morph: m, circles: a, mapNote: Math.min(a, 1 - smooth(m / 0.25)), outline: smooth((m - 0.85) / 0.15), veil: Math.min(1, m * 1.4), gray: Math.min(a, 1 - smooth(m / 0.2)) };
}
/** The step's petition-pack spec and the second of the step at `time`; null on a step without one. */
export function petitionPackOf(clip: Pick<Story, 'steps'>, time: number): { u: number } | null {
  let start = 0;
  for (const st of clip.steps) {
    if (st.clip === false) continue;
    if (time < start + st.duration || st === clip.steps[clip.steps.length - 1]) return (st as { petitionPack?: object }).petitionPack ? { u: time - start } : null;
    start += st.duration;
  }
  return null;
}
