// The rewrite pilot: a PUBLISHED story told again by the engine. The facts, the figures, the sources and the question
// stay the published story's own; the arc, the layout templates, the cameras and the theme are the engine's. Pure,
// like generate.ts: the published story and the generator's input in, a variant and its diff out. Nothing is written
// here.
//   - planOf: which admitted fact is each figure / chart of the published story, which are lost (a fact the engine cannot
//     say is a FAIL, never dropped quietly), and the pin (hero, context, comparisons, "how we know");
//   - rewriteStory: generateStory with the pin, the published sources and question put back;
//   - diffOf: what changed, what stayed, what was lost.
import { baseKeys } from './extract';
import type { Fact } from './fact';
import { generateStory, type GenInput, type GenResult, type Pin } from './generate';
import * as P from './phrases';

type Txt = P.Txt;
/** A published story as the rewrite reads it (stories/*.json). */
export interface Published {
  id: string; place: string; title?: Txt; theme?: string; cover?: { text?: Txt };
  clip?: { climax?: number; endSources?: Txt };
  steps: { text?: Txt; chapter?: Txt; title?: Txt; short?: { text?: Txt }[]; figure?: unknown; chart?: string; chartHeadline?: Txt; chartDek?: Txt; kitCard?: unknown; info?: Txt; credits?: string[] }[];
}
/** One figure or chart of the published story: where it is and the admitted fact it is (null = lost). */
export interface Cited { ref: string; step: number; fact: string | null; why?: string }
export interface Plan { story: string; cited: Cited[]; lost: Cited[]; pin: Pin | null; problems: string[] }

/** The engine's arc holds at most this many comparisons (6-8 steps, G4). */
export const MAX_COMPARES = 4;
const KEY = /\{([\w-]+)\.([\w-]+)\}/g;
const isQ = (t?: Txt) => !!t && t.en.trim().endsWith('?') && t.ro.trim().endsWith('?');

/** Every text of a step a viewer reads (the figures are cited only there, as {layer.key}). */
const textsOf = (st: Published['steps'][number]) => JSON.stringify([st.text, st.short, st.chapter, st.title, st.figure, st.chartHeadline, st.chartDek, st.kitCard, st.info]);

/** The figures and charts of a published story, each matched to an admitted fact (a key's format suffix, -d0 / -r1, is
 *  the same figure: extract.ts baseKeys). */
export function citedOf(pub: Published, facts: Fact[]): Cited[] {
  const byKey = new Map(facts.filter((f) => !f.series).map((f) => [`${f.layer}.${f.key}`, f]));
  const bySeries = new Map(facts.filter((f) => f.series).map((f) => [f.series!, f]));
  const out: Cited[] = [], seen = new Set<string>();
  pub.steps.forEach((st, i) => {
    for (const m of textsOf(st).matchAll(KEY)) {
      const f = baseKeys(m[2]).map((k) => byKey.get(`${m[1]}.${k}`)).find(Boolean);
      const id = f ? f.id : `${m[1]}.${m[2]}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ ref: `{${m[1]}.${m[2]}}`, step: i, fact: f?.id ?? null, ...(f ? {} : { why: 'not an admitted figure (a text key, a technical key, or a layer without a tier)' }) });
    }
    if (st.chart && !seen.has(`chart:${st.chart}`)) {
      seen.add(`chart:${st.chart}`);
      const f = bySeries.get(st.chart);
      out.push({ ref: `chart ${st.chart}`, step: i, fact: f?.id ?? null, ...(f ? {} : { why: 'not an admitted series (under 3 values, or a kind the templates do not draw)' }) });
    }
  });
  return out;
}

/** The published story's question: its cover, else its title, else its first chapter that asks, else its first step
 *  sentence that is a question (with no figure), else null. */
export function questionOf(pub: Published): Txt | null {
  if (isQ(pub.cover?.text)) return pub.cover!.text!;
  if (isQ(pub.title)) return pub.title!;
  const ch = pub.steps.map((s) => s.chapter).find(isQ);
  if (ch) return ch;
  return pub.steps.map((s) => s.text).find((t) => isQ(t) && !/\{|\d/.test(`${t!.en}${t!.ro}`)) ?? null;
}
/** Its closing question back to the viewer: the last step's sentence that asks, else null. */
export function endQuestionOf(pub: Published): Txt | null {
  const t = pub.steps[pub.steps.length - 1]?.text;
  if (!t) return null;
  const last = (s: string) => { const parts = s.trim().split(/(?<=[.!?])\s+/); const q = [...parts].reverse().find((p) => p.endsWith('?')); return q && !/\d|\{/.test(q) ? q : null; };
  const en = last(t.en), ro = last(t.ro);
  return en && ro ? { en, ro } : null;
}

/** The pin: the hero is the figure of the published climax step (clip.climax) when it has one the engine can show (a
 *  module and a camera), else the first such figure; a completeness figure goes to "how we know"; the first other
 *  figure before the hero is the context; every other one is a comparison, in the published order. */
export function planOf(pub: Published, facts: Fact[], group = true): Plan {
  const cited = citedOf(pub, facts), lost = cited.filter((c) => !c.fact), problems: string[] = [];
  const byId = new Map(facts.map((f) => [f.id, f]));
  const kept = cited.filter((c) => c.fact).map((c) => ({ c, f: byId.get(c.fact!)! }));
  const showable = (f: Fact) => !!f.module && !!f.cam;
  const climax = pub.clip?.climax;
  const own = questionOf(pub);
  if (lost.length) problems.push(...lost.map((l) => `lost: ${l.ref} (step ${l.step + 1}): ${l.why}`));
  if (!pub.title) problems.push('no title to keep');
  // the arc around one hero: "how we know" a completeness figure, the context the first other figure before the hero,
  // every other one a comparison in the published order (two at least, or one and "how we know": a wider look with no
  // figure fills the arc to 6 steps)
  const around = (hero: (typeof kept)[number]) => {
    // a figure of the hero's own published step rides with it
    const rest = kept.filter((x) => x !== hero && !(group && !x.f.series && !hero.f.series && x.c.step === hero.c.step));
    const how = rest.find((x) => x.f.quality && x.f.unit === '%') ?? null;
    const others = rest.filter((x) => x !== how);
    const context = others.find((x) => x.c.step <= hero.c.step && !x.f.series) ?? null;
    const steps = new Set<number>();
    const compares: (string | null)[] = others.filter((x) => x !== context).filter((x) => !group || x.f.series || (!steps.has(x.c.step) && !!steps.add(x.c.step))).map((x) => x.f.id);
    while (compares.length < (how ? 1 : 2)) compares.push(null);
    return { hero, how, context, compares };
  };
  // the hero: the figure of the published climax (clip.climax) when the engine can show it (a module and a camera),
  // else the showable figure whose arc is the shortest that holds every other fact (fewer comparisons keep the climax in
  // 40-70 %, G4), the first in the published order on a tie
  const heroes = kept.filter((x) => showable(x.f) && !x.f.quality);
  const arcs = heroes.map(around), atClimax = arcs.find((a) => a.hero.c.step === climax && a.compares.length <= MAX_COMPARES);
  const fit = atClimax ?? [...arcs].sort((a, b) => a.compares.length - b.compares.length).find((a) => a.compares.length <= MAX_COMPARES);
  if (!heroes.length) problems.push('no figure the engine can show as the hero (a module and a camera)');
  else if (!fit) problems.push(`${Math.min(...arcs.map((a) => a.compares.length))} comparisons at the least: the arc holds ${MAX_COMPARES} (8 steps); the facts after the fourth would be lost`);
  // a published story that asks nothing keeps its title; the cover asks the hero module's own question (the engine's)
  const question = own ?? (fit?.hero.f.module ? P.MODULE_TEXT[fit.hero.f.module]?.question : undefined) ?? null;
  if (fit && !question) problems.push('no question: the published story asks none and the hero module has none');
  if (!fit || !question || !pub.title || problems.length) return { story: pub.id, cited, lost, pin: null, problems };
  return {
    story: pub.id, cited, lost, problems,
    pin: { hero: fit.hero.f.id, context: fit.context?.f.id ?? null, compares: fit.compares, how: fit.how?.f.id ?? null, title: pub.title, question, end: endQuestionOf(pub), lines: linesOf(pub, kept.map((x) => x.f)), charts: chartsOf(pub) },
  };
}

const bare = (s: string) => s.replace(/\{[^}]*\}/g, ' ');
const isCaps = (s: string) => /\p{L}/u.test(bare(s)) && bare(s) === bare(s).toUpperCase();
/** "{x} LINES CROSS THE WATER" -> "{x} lines cross the water" (the keys untouched, the first letter up). */
export const sentenceCase = (s: string) => {
  const low = s.split(/(\{[^}]*\})/).map((p) => (p.startsWith('{') ? p : p.toLowerCase())).join('');
  return low.replace(/^(\s*)(\p{L})/u, (_m, sp: string, c: string) => sp + c.toUpperCase());
};

/** The published sentences that cite each fact: the short lines, then each sentence of the step text, in both languages
 *  side by side (the same count of sentences, else the whole text). The engine keeps one only if it passes its rules. */
export function linesOf(pub: Published, facts: Fact[]): Record<string, Txt[]> {
  const out: Record<string, Txt[]> = {};
  const split = (s: string) => s.trim().split(/(?<=[.!?])\s+(?=[A-ZĂÂÎȘȚ{])/u);
  for (const st of pub.steps) {
    // a short line set in capitals is also offered in sentence case: the same words, the engine's lines are never
    // in capitals (the variant's diff says which were)
    const shorts = (st.short ?? []).flatMap((l) => (l.text ? [l.text] : []));
    const cands: Txt[] = [...shorts, ...shorts.filter((t) => isCaps(t.en) && isCaps(t.ro)).map((t) => ({ en: sentenceCase(t.en), ro: sentenceCase(t.ro) }))];
    if (st.text) { const en = split(st.text.en), ro = split(st.text.ro); if (en.length === ro.length) en.forEach((e, i) => cands.push({ en: e, ro: ro[i] })); else cands.push(st.text); }
    for (const f of facts) {
      const cites = new RegExp(`\\{${f.layer}\\.${f.key}(?:-[\\w-]+)?\\}`);
      for (const t of cands) if (cites.test(t.en) && cites.test(t.ro)) (out[f.id] ??= []).push(t);
    }
  }
  return out;
}

/** The headline and dek of the published step that draws it. */
export const chartsOf = (pub: Published): Record<string, { headline?: Txt; dek?: Txt }> =>
  Object.fromEntries(pub.steps.filter((s) => s.chart).map((s) => [s.chart!, { ...(s.chartHeadline ? { headline: s.chartHeadline } : {}), ...(s.chartDek ? { dek: s.chartDek } : {}) }]));

/** The sources of a published story: its step credits (place source ids) and its end sources line. */
export const sourcesOf = (pub: Published) => ({ credits: [...new Set(pub.steps.flatMap((s) => s.credits ?? []))].sort(), endSources: pub.clip?.endSources ?? null });

export const rewriteId = (pub: Published, seed: number) => `00-rescriere-${pub.id.replace(/^\d\d-/, '')}-${seed}`;

/** The published story told by the engine, for one seed. Throws when the plan has a problem: nothing is told with a
 *  fact lost. */
export function rewriteStory(inp: GenInput, pub: Published, seed: number): GenResult & { plan: Plan } {
  const grouped = tell(inp, pub, seed, true);
  if (grouped && diffOf(pub, grouped.story, inp.facts).pass) return grouped;
  const single = tell(inp, pub, seed, false);
  if (!single) throw new Error(`rewrite of ${pub.id}: ${planOf(pub, inp.facts, false).problems.join('; ')}`);
  return single;
}

function tell(inp: GenInput, pub: Published, seed: number, group: boolean): (GenResult & { plan: Plan }) | null {
  const plan = planOf(pub, inp.facts, group);
  if (!plan.pin || plan.problems.length) return null;
  const r = generateStory({ ...inp, pin: plan.pin }, seed);
  // the numbers as the published story writes them: a figure it rounds with a format suffix ({x-r1}) keeps it
  let text = JSON.stringify(r.story);
  for (const c of plan.cited) {
    const m = /^\{([\w-]+)\.([\w-]+)\}$/.exec(c.ref), f = c.fact ? inp.facts.find((x) => x.id === c.fact) : null;
    if (m && f && m[2] !== f.key) text = text.split(`{${f.layer}.${f.key}}`).join(c.ref);
  }
  const story = JSON.parse(text) as Record<string, unknown>, src = sourcesOf(pub);
  story.id = rewriteId(pub, seed);
  story.title = pub.title;
  // the sources stay the published ones: the same credits on every step that shows data, the same end line
  if (src.credits.length) for (const st of story.steps as { credits?: string[]; modules?: string[] }[]) if (st.credits) st.credits = [...src.credits];
  if (src.endSources) story.clip = { ...(story.clip as Record<string, unknown>), endSources: src.endSources };
  return { ...r, story, plan };
}

/** What a variant keeps and changes against its published story. A FAIL when a cited fact of the published story is not
 *  cited by the variant, the question or the sources differ. */
export interface RewriteDiff { story: string; variant: string; kept: string[]; changed: string[]; lost: string[]; pass: boolean }
export function diffOf(pub: Published, variant: Record<string, unknown>, facts: Fact[], layouts: string[] = []): RewriteDiff {
  const v = variant as unknown as Published;
  const a = citedOf(pub, facts), b = new Set(citedOf(v, facts).map((c) => c.fact ?? c.ref));
  const lost = a.filter((c) => !b.has(c.fact ?? c.ref)).map((c) => `${c.ref} (published step ${c.step + 1})`);
  const kept: string[] = [], changed: string[] = [];
  kept.push(`facts: ${a.length - lost.length} of ${a.length} (${a.map((c) => c.ref).join(', ')})`);
  // the same fact written with another format (a rounding suffix, -r1 / -d0): the figure shown may round differently
  const vText = JSON.stringify(variant.steps), vRefs = citedOf(v, facts);
  for (const c of a.filter((x) => x.fact && x.ref.startsWith('{') && !vText.includes(x.ref))) {
    const other = vRefs.find((y) => y.fact === c.fact);
    if (other) changed.push(`number format: ${c.ref} -> ${other.ref} (the same figure, rounded as the engine writes it)`);
  }
  const q = questionOf(pub), vq = (variant.title as Txt | undefined), vc = (variant.cover as { text?: Txt })?.text;
  const sameQ = JSON.stringify(pub.title) === JSON.stringify(vq) && (!q || JSON.stringify(vc) === JSON.stringify(q));
  (sameQ ? kept : lost).push(q ? `question: "${q.en}"; title "${pub.title?.en}"` : `title "${pub.title?.en}" (the published story asks no question)`);
  if (!q) changed.push(`question: none in the published story; the cover asks the module's: "${vc?.en}"`);
  const s0 = sourcesOf(pub), s1 = sourcesOf(v);
  const sameS = s0.credits.every((c) => s1.credits.includes(c)) && JSON.stringify(s0.endSources) === JSON.stringify(s1.endSources);
  (sameS ? kept : lost).push(`sources: credits [${s0.credits.join(', ') || 'none on the steps'}]${s0.endSources ? ', the end line' : ''}`);
  const added = s1.credits.filter((c) => !s0.credits.includes(c));
  if (added.length) changed.push(`sources named on the steps (the layer's own credits, place.json): + ${added.join(', ')}`);
  changed.push(`steps: ${pub.steps.length} -> ${v.steps.length}${layouts.length ? ` (${layouts.join(', ')})` : ''}`);
  if (pub.theme !== variant.theme) changed.push(`theme: ${pub.theme ?? '-'} -> ${String(variant.theme)}`);
  changed.push('cameras: the engine\'s (cover wide, context, push-in on the reveal, comparisons, end wide; one bearing after the opening)');
  changed.push('texts: the engine\'s sentences, the story\'s own line reused where it cites the fact and passes the rules');
  return { story: pub.id, variant: String(variant.id), kept, changed, lost, pass: !lost.length };
}
