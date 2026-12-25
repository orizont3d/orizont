// The generator's own gates (spec 6) that the app had no function for: G1 (admitted facts), G7 (legend = map), G8 (fx off
// but the one hero effect), G9 (data colors: modules per step, the theme), G13 (performance), G14 (the chart answers the
// fact's kind, WARN). Pure: a story and its meta in, findings out. The other gates are the app's own functions, called by
// the runner (scripts/gen-gates.mts): P-1..P-5, G2, G3, G11; G4-G6 and G10 are the engine's (generate.ts genProblems),
// G12 is over a set of stories (the runner).
import { g1Problems, type Blocklist, type WithheldLike } from './extract';
import type { Beat } from './arc';
import type { Cam, Fact } from './fact';
import { genProblems, type GenMeta } from './generate';

export type GateId = 'P-1' | 'P-2' | 'P-3' | 'P-4' | 'P-5' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8' | 'G9' | 'G10' | 'G11' | 'G12' | 'G13' | 'G14';
export type GateStatus = 'PASS' | 'FAIL' | 'WARN';
export interface GateResult { id: GateId; status: GateStatus; findings: string[] }
/** The order of the report: the gates that are never cut first (spec 8), then the rest. */
export const GATE_ORDER: GateId[] = ['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'G1', 'G2', 'G3', 'G10', 'G4', 'G5', 'G6', 'G7', 'G8', 'G11', 'G13', 'G9', 'G12', 'G14'];
export const WARN_ONLY = new Set<GateId>(['G14']);

export const gate = (id: GateId, findings: string[]): GateResult => ({ id, status: findings.length ? (WARN_ONLY.has(id) ? 'WARN' : 'FAIL') : 'PASS', findings });

/** G4, G5, G6, G10 again, on the story as written (not the engine's own list): its steps' layouts, durations and cameras,
 *  the reveal at the step that says the hero. A story changed after the engine (or not from it) is judged on its bytes. */
export function engineFindings(story: Record<string, unknown>, meta: GenMeta): string[] {
  const steps = stepsOf(story), reveal = meta.lines.find((l) => l.fact === meta.hero)?.step ?? -1;
  const arc = steps.map((_, i) => ({ layout: meta.layouts[i], beat: (i === reveal ? 'reveal' : 'context') as Beat }));
  return genProblems(story, arc, steps.map((st) => Number(st.duration) || 0), steps.map((st) => st.cam as Cam));
}

type Step = Record<string, unknown> & { modules?: string[]; fx?: Record<string, unknown>; key?: unknown; chart?: string };
const stepsOf = (story: Record<string, unknown>) => (story.steps as Step[]) ?? [];
const on = (v: unknown) => !!v && typeof v === 'object' && (v as { enabled?: unknown }).enabled === true;

/** G1: every fact the story says is admitted (tier A / B / C, a non-zero number, extracted, not withheld, not blocklisted). */
export function g1Findings(meta: GenMeta, facts: Fact[], ctx: { withheld: WithheldLike | null; blocklist: Blocklist; freeApp: boolean }): string[] {
  const byId = new Map(facts.map((f) => [f.id, f]));
  return meta.facts.flatMap((id) => { const f = byId.get(id); return !f ? [`G1: ${id} is not an admitted fact`] : g1Problems(f, ctx).map((p) => `G1: ${id}: ${p}`); });
}

/** G7 (simple form): a legend (`fx.stepLegend` or `key`) only on a step that draws a module (the legend is what is on the map). */
export function g7Findings(story: Record<string, unknown>): string[] {
  return stepsOf(story).flatMap((st, i) => ((st.fx?.stepLegend || st.key) && !(st.modules ?? []).length ? [`G7: step ${i + 1} has a legend and draws no module`] : []));
}

/** The effects allowed without a reason: the chart's box and the step's legend. */
const FREE_FX = new Set(['chartBox', 'stepLegend']);
export function g8Findings(story: Record<string, unknown>, meta: GenMeta): string[] {
  const out: string[] = [], families = new Set<string>();
  stepsOf(story).forEach((st, i) => {
    for (const [k, v] of Object.entries(st.fx ?? {})) {
      if (FREE_FX.has(k)) continue;
      if (on(v)) { families.add(k); if (k !== meta.heroEffect?.fx) out.push(`G8: step ${i + 1} turns on fx.${k}, not the story's hero effect`); }
    }
  });
  if (families.size > 1) out.push(`G8: ${families.size} effects on (${[...families].sort().join(', ')}): at most one`);
  if (families.size && !meta.heroEffect?.why) out.push('G8: an effect on without its reason');
  return out;
}

/** G9 (simple form): at most 3 data layers (modules) on a step, and the story's theme among the themes the generator was given. */
export function g9Findings(story: Record<string, unknown>, themes: readonly string[]): string[] {
  const out = stepsOf(story).flatMap((st, i) => ((st.modules ?? []).length > 3 ? [`G9: step ${i + 1} draws ${(st.modules ?? []).length} modules (at most 3 data colors)`] : []));
  if (!themes.includes(String(story.theme))) out.push(`G9: theme ${String(story.theme)} is not one of ${themes.join(', ')}`);
  return out;
}

/** The heavy things: realism themes, the section and x-ray effects. */
const HEAVY_FX = new Set(['sectionBlock', 'xray']);
/** G13: at most 3 modules in the story, nothing heavy (the one-renderer rule is PP-THREE-RENDERERS, run by the runner). */
export function g13Findings(story: Record<string, unknown>): string[] {
  const out: string[] = [];
  const mods = (story.modules as string[]) ?? [];
  if (mods.length > 3) out.push(`G13: ${mods.length} modules (at most 3)`);
  if (/^realism-/.test(String(story.theme))) out.push(`G13: the heavy theme ${String(story.theme)}`);
  stepsOf(story).forEach((st, i) => { for (const [k, v] of Object.entries(st.fx ?? {})) if (HEAVY_FX.has(k) && on(v)) out.push(`G13: step ${i + 1} fx.${k} is on the heavy list`); });
  return out;
}

/** The chart that answers a kind of fact (D1): by hour -> a peak, by year -> a trend, classes -> the top. */
const SERIES_FOR: Record<string, string[]> = { 'series-peak': ['hours'], 'series-trend': ['years'], 'series-top': ['categories', 'ordered'], 'series-spread': ['hours', 'years', 'categories', 'ordered'] };
/** G14 (WARN): a chart step's series has the shape its fact's kind asks for. */
export function g14Findings(story: Record<string, unknown>, facts: Fact[], seriesKind: (series: string) => string | null): string[] {
  const bySeries = new Map(facts.filter((f) => f.series).map((f) => [f.series!, f]));
  return stepsOf(story).flatMap((st, i) => {
    if (!st.chart) return [];
    const f = bySeries.get(st.chart), k = seriesKind(st.chart);
    if (!f || !k) return [`G14: step ${i + 1} chart ${st.chart}: no fact or no series kind to check`];
    return SERIES_FOR[f.kind]?.includes(k) ? [] : [`G14: step ${i + 1} chart ${st.chart} is "${k}", the fact (${f.kind}) asks ${SERIES_FOR[f.kind]?.join(' / ')}`];
  });
}
