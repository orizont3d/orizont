// The story generator (spec 4, 5): a pure function (place, seed) -> a story in the EXISTING schema. No DOM, no fetch, no
// file, no clock: the caller hands in the admitted facts (extract.ts), the modules, the place, the layout templates
// (tools/story-templates/layouts/) and the approved stories. The generator renders nothing; Play and Story run what it
// writes with the code they have. Every figure in a text is a {layer.key}; the seed only picks among what the data allow.
import { arcProblems, beatsOf, climaxShare, durationsOf, type ArcStep, type Layout } from './arc';
import { camChanged, pitchCap, contextCam, coverCam, endCam, limitTurns, motionProblems, otherFrame, pushIn, tidy, wideCam, type PlaceCam } from './camera';
import { baseKeys, unitOf, type ManifestLike, type StoryLike, type StoryRef } from './extract';
import type { Cam, Fact } from './fact';
import defaults from './defaults.json';
import * as P from './phrases';
import { rngOf, type Rng } from './prng';
import { isHero, rankFacts, type Scored } from './score';

type Txt = P.Txt;
export const GENERATOR_VERSION = 1;
/** Spec 4.1: the hero is drawn among the best K by score, weighted by the score. */
export const HERO_K = 12;
/** The theme is a parameter. The seed picks from `themes`, unless the input names one `theme`. */
export const DEFAULT_THEMES: readonly string[] = defaults.themes;
export const DEFAULT_THEME_WEIGHTS: readonly number[] = defaults.themeWeights;
/** Seconds into a step its line comes in: well after the flight starts, in the cuts too (M1: at most 2 changes in 0.5 s). */
export const LINE_AT = 1.1;
/** At most this many words on a line. */
export const MAX_WORDS = 15;

/** A module the place has (its own title and question are not used in texts: see phrases.ts MODULE_TEXT). */
export interface GenModule { id: string; title: Txt; question: Txt | null }
export interface GenPlace extends PlaceCam { id: string; name: Txt; layerCredits?: Record<string, string | string[]>; sources?: Record<string, { credit?: string } | unknown> }
export interface Skeleton { story?: Record<string, unknown>; step: Record<string, unknown> }
export interface Layouts { base: Record<string, unknown>; skeletons: Record<string, Skeleton> }
export interface GenInput {
  place: GenPlace;
  /** The admitted facts of the place (extractFacts(...).facts). */
  facts: Fact[];
  /** The day freshness is measured from (score.ts newestExtracted). */
  asOf: string;
  modules: GenModule[];
  manifest: ManifestLike;
  manifestDigest: string;
  layouts: Layouts;
  /** The approved stories and where each fact was cited. */
  stories: StoryLike[];
  storyRefs: Record<string, StoryRef>;
  /** The themes the seed picks from, their weights, or one theme for every seed. */
  themes?: readonly string[]; themeWeights?: readonly number[]; theme?: string;
  /** Copy the hero's effect from its approved source step (default defaults.json heroEffect). */
  heroEffect?: boolean;
  /** The line the story's about text ends with (default defaults.json aboutLine; null = none). */
  aboutLine?: Txt | null;
  /** The rewrite pilot: a published story's own facts, pinned. Without it the seed draws the facts. */
  pin?: Pin;
}
/** The facts a rewrite keeps, by id (Fact.id), and the words of the published story it keeps: its title and question.
 *  `context: null` = a context line with no figure; `compares` 1-4 (a null = a wider look with no figure); `how` the
 *  "how we know" figure or null; `end` the published closing question, else the engine's own. */
export interface Pin { hero: string; context: string | null; compares: (string | null)[]; how: string | null; title: Txt; question: Txt; end?: Txt | null;
  /** The published story's own sentences that cite each fact (by Fact.id), tried before any other story's. */
  lines?: Record<string, Txt[]>;
  charts?: Record<string, { headline?: Txt; dek?: Txt }> }
export interface GenMeta {
  seed: number; manifestDigest: string; version: number;
  /** The hero first, then the facts of the other steps, in step order. */
  facts: string[];
  hero: string; heroScore: number; theme: string; layouts: Layout[]; climax: number;
  /** The one effect copied from the hero's approved step, and the reason, written automatically. */
  heroEffect: { fx: string; from: string; why: string } | null;
  /** Per line with a figure: the approved sentence or a template. */
  lines: { step: number; from: 'author' | 'template'; fact: string }[];
}
export interface GenResult { story: Record<string, unknown>; meta: GenMeta; problems: string[] }

// ---- small helpers ----

const words = (s: string) => s.replace(/\*\*|\[\[|\]\]/g, '').replace(/\{[^}]+\}/g, '0').trim().split(/\s+/).filter(Boolean).length;
const both = (t: Txt) => Math.max(words(t.en), words(t.ro));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const merge = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k] as Record<string, unknown>, v as Record<string, unknown>) : clone(v);
  return a;
};
const ph = (key: string) => `{${key}}`;
const isModelled = (f: Fact) => f.honesty === 'modelled' || f.honesty === 'mixed';
const SAYS_ESTIMATE = /estimat|model|simulat/i;
const T_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** The figure with its unit as the text says it. */
function figOf(layer: string, key: string, unit: string | null): Txt {
  const u = P.UNIT_WORDS[unit ?? 'pcs'] ?? P.UNIT_WORDS.pcs;
  return { en: `${ph(`${layer}.${key}`)}${u.en}`, ro: `${ph(`${layer}.${key}`)}${u.ro}` };
}
const withMark = (t: Txt, mark: boolean): Txt => (mark && !SAYS_ESTIMATE.test(t.en) ? { en: `${t.en} ${P.ESTIMATED.en}`, ro: `${t.ro} ${P.ESTIMATED.ro}` } : t);

/** The first variant (from the seed's pick on) that stays within 15 words once filled; else the shortest. */
function line(rng: Rng, variants: Txt[], slots: Record<string, Txt | undefined>, mark = false): Txt {
  const start = rng.int(0, variants.length - 1);
  const filled = variants.map((_, i) => withMark(P.fill(variants[(start + i) % variants.length], slots), mark));
  return filled.find((t) => both(t) <= MAX_WORDS) ?? filled.reduce((a, b) => (both(b) < both(a) ? b : a));
}

function authorLine(f: Fact, inp: GenInput, admitted: Map<string, Fact>): Txt | null {
  if (f.series) return null;
  const ref = inp.storyRefs[f.id];
  const st = ref ? inp.stories.find((s) => s.id === ref.story)?.steps[ref.step] as { short?: { text?: Txt }[]; text?: Txt } | undefined : undefined;
  // a rewrite tries the published story's own sentences first
  const cands = [...(inp.pin?.lines?.[f.id] ?? []), ...(st?.short ?? []).map((l) => l.text), st?.text].filter((t): t is Txt => !!t && typeof t.en === 'string' && typeof t.ro === 'string');
  const cites = new RegExp(`\\{${f.layer}\\.${f.key}(?:-[\\w-]+)?\\}`);
  for (const t of cands) {
    if (!cites.test(t.en) || !cites.test(t.ro)) continue;
    const keys = [...`${t.en} ${t.ro}`.matchAll(/\{([\w-]+)\.([\w-]+)\}/g)].flatMap((m) => baseKeys(m[2]).map((k) => `${m[1]}.${k}`));
    const facts = keys.map((k) => admitted.get(k));
    if (facts.some((x) => !x)) continue;
    const bad = (s: string) => {
      const bare = s.replace(/\{[^}]*\}/g, ' ').replace(/\[\[|\]\]/g, '');
      return /\d/.test(bare) || /[\u2013\u2014]/.test(s) || /\s[-\u2010-\u2015]{1,2}\s/.test(s) || /\b(because|due to|led to|caused|thanks to|din cauza|a dus la|datorit)/i.test(bare)
        || (/\p{L}/u.test(bare) && bare === bare.toUpperCase()) || /\n/.test(s);
    };
    if (bad(t.en) || bad(t.ro)) continue;
    const end = (s: string) => (/[.?!…]["”»')\]]*$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
    const out = withMark({ en: end(t.en), ro: end(t.ro) }, facts.some((x) => isModelled(x!)));
    if (both(out) <= MAX_WORDS) return out;
  }
  return null;
}

/** Credit keys of a layer, as the place names them (layerCredits, else the source's own credit). */
function creditsOf(place: GenPlace, layer: string): string[] {
  const lc = place.layerCredits?.[layer];
  if (lc) return Array.isArray(lc) ? [...lc] : [lc];
  const src = place.sources?.[layer] as { credit?: unknown } | undefined;
  return typeof src?.credit === 'string' ? [src.credit] : [];
}

/** "YYYY-MM-DDTHH:MM" moved by h hours (calendar arithmetic only; no clock, no time zone). */
function shiftT(t: string, h: number): string {
  const [d, hm] = t.split('T'), [Y, M, D] = d.split('-').map(Number), [hh, mm] = hm.split(':').map(Number);
  const x = new Date(Date.UTC(Y, M - 1, D, hh + h, mm));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${x.getUTCFullYear()}-${p(x.getUTCMonth() + 1)}-${p(x.getUTCDate())}T${p(x.getUTCHours())}:${p(x.getUTCMinutes())}`;
}
/** The fact's own time, else noon of the day its data were read. */
function timeOf(f: Fact): string {
  const day = (f.extracted ?? '2026-01-01').slice(0, 10);
  if (f.t && T_RE.test(f.t)) return f.t;
  if (f.t && /^\d{2}:\d{2}$/.test(f.t)) return `${day}T${f.t}`;
  return `${day}T12:00`;
}

const seriesKindOf = (inp: GenInput, f: Fact) => inp.manifest[f.layer]?.series?.find((s) => s.id === f.key)?.kind ?? 'ordered';
const SERIES_KINDS = new Set(['series-peak', 'series-top', 'series-trend', 'series-spread']);
type SeriesKind = 'series-peak' | 'series-top' | 'series-trend' | 'series-spread';

/** A fact the generator can say: a series (a chart), a count, or a figure with a unit. */
const sayable = (f: Fact) => !!f.series || f.kind === 'count' || f.kind === 'part-of' || !!f.unit;

/** The heroes of a place (spec 3.3 isHero, plus what a story needs: a module with a title, a camera, a sayable figure). */
export function heroesOf(inp: GenInput): Scored[] {
  const mods = new Set(inp.modules.map((m) => m.id));
  return rankFacts(inp.facts, inp.asOf).filter((s) => isHero(s.parts, s.fact) && !!s.fact.cam && !!s.fact.module && mods.has(s.fact.module) && !!P.MODULE_TEXT[s.fact.module] && sayable(s.fact));
}

// ---- the generator ----

export function generateStory(inp: GenInput, seed: number): GenResult {
  const rng = rngOf(seed);
  const pinProblems: string[] = [];
  const authorOnly = (f: Fact, authorText: Txt | null, step: number, fallback: () => Txt): Txt => {
    if (!inp.pin || authorText) return authorText ?? fallback();
    pinProblems.push(`rewrite: step ${step + 1}: no sentence of hers for ${f.layer}.${f.key} passes the rules (15 words, no typed number, no dash)`);
    return fallback();
  };
  const chartText = (f: Fact, sk: SeriesKind, axis: Txt) => {
    const own = f.series ? inp.pin?.charts?.[f.series] : undefined;
    return { headline: own?.headline ?? rng.pick(P.CHART_HEADLINE[sk]), dek: own?.dek ?? P.fill(P.CHART_DEK[0], slots({ axis })),
      line: inp.pin ? withMark(P.SERIES_LINE[sk][P.SERIES_LINE[sk].length - 1], isModelled(f)) : line(rng, P.SERIES_LINE[sk], slots({ axis }), isModelled(f)) };
  };
  const admitted = new Map(inp.facts.map((f) => [`${f.layer}.${f.key}`, f]));
  const placeName = inp.place.name;

  // 1. the hero (weighted by its score among the best K; a rewrite's pinned fact)
  const pin = inp.pin;
  const pinned = (id: string) => { const f = inp.facts.find((x) => x.id === id); if (!f) throw new Error(`rewrite: ${id} is not an admitted fact of ${inp.place.id}`); return f; };
  const heroes = pin ? [] : heroesOf(inp).slice(0, HERO_K);
  if (!pin && !heroes.length) throw new Error(`no hero fact for ${inp.place.id}: nothing to tell (see reports/generator/facts-${inp.place.id}.json)`);
  const heroS = pin ? { fact: pinned(pin.hero), parts: { score: 0 } } : rng.weighted(heroes, (s) => s.parts.score), hero = heroS.fact;
  const words = pin ? { title: pin.title, question: pin.question } : P.MODULE_TEXT[hero.module!];
  const title = words.title;

  // 2. the theme (one per story, never per step)
  const themes = inp.themes ?? DEFAULT_THEMES, weights = inp.themeWeights ?? DEFAULT_THEME_WEIGHTS;
  const drawn = rng.weighted(themes.map((t, i) => ({ t, w: weights[i] ?? 1 })), (x) => x.w).t;
  const theme = inp.theme ?? drawn;

  // 2b. the hero effect: the first effect on in the hero's approved source step, copied as is, at most one per story,
  // on the reveal step; the reason written from where it comes
  let heroEffect: GenMeta['heroEffect'] = null, effectObj: unknown = null;
  const ref = inp.storyRefs[hero.id];
  if ((inp.heroEffect ?? defaults.heroEffect) && ref) {
    const fx = (inp.stories.find((x) => x.id === ref.story)?.steps[ref.step]?.fx ?? null) as Record<string, unknown> | null;
    const on = Object.entries(fx ?? {}).find(([, v]) => v && typeof v === 'object' && (v as { enabled?: unknown }).enabled === true);
    if (on) { effectObj = clone(on[1]); heroEffect = { fx: on[0], from: `${ref.story} step ${ref.step + 1}`, why: `from ${ref.story} step ${ref.step + 1}, approved in Play` }; }
  }

  // 3. "how we know": a completeness figure of the hero's layer, on half the seeds that have one
  const qualities = inp.facts.filter((f) => f.quality && f.layer === hero.layer && f.unit === '%');
  const quality = pin ? (pin.how ? pinned(pin.how) : null) : qualities.length && rng.chance(0.5) ? rng.pick(qualities) : null;

  // 4. the comparisons: figures of known honesty drawn by the same module, the same layer first
  const wholeKey = hero.whole ? `${hero.whole.layer}.${hero.whole.key}` : null;
  const ranked = new Map(rankFacts(inp.facts, inp.asOf).map((s) => [s.fact.id, s.parts.score]));
  const pool = inp.facts.filter((f) => f.module === hero.module && f.id !== hero.id && !f.quality && f.honesty !== 'unknown' && sayable(f)
    && `${f.layer}.${f.key}` !== wholeKey && (!hero.series || f.series !== hero.series));
  const comps: (Fact | null)[] = pin ? pin.compares.map((id) => (id ? pinned(id) : null)) : [];
  for (let i = 0; !pin && i < (quality ? 1 : 2); i++) {
    const left = pool.filter((f) => !comps.includes(f) && !(f.series && comps.some((c) => c?.series)));
    comps.push(left.length ? rng.weighted(left, (f) => ((ranked.get(f.id) ?? 0) + 1) * (f.layer === hero.layer ? 2 : 1)) : null);
  }

  // 5. the arc and its layouts
  const sk = hero.series ? (hero.kind as SeriesKind) : null;
  const revealLayout: Layout = sk ? (sk === 'series-peak' && seriesKindOf(inp, hero) === 'hours' ? 'clock-run' : 'map-chart-card') : 'number-reveal';
  const arc = beatsOf(revealLayout, comps.map((c) => (c?.series ? 'map-chart-card' : 'hero-map-pill')), !!quality);
  const durations = durationsOf(arc);

  // 6. the cameras, in step order
  const heroCam = hero.cam!;
  const ctx = contextCam(heroCam), climax = pushIn(ctx, rng);
  const turn: 1 | -1 = rng.chance(0.5) ? 1 : -1;
  const raw: Cam[] = [];
  let compSeen = 0, prev: Cam = climax;
  for (const s of arc) {
    if (s.beat === 'question') raw.push(coverCam(inp.place, rng));
    else if (s.beat === 'context') raw.push(ctx);
    else if (s.beat === 'reveal') raw.push(climax);
    else if (s.beat === 'compare') { const c = comps[compSeen++]; prev = otherFrame(prev, c?.cam && c.cam !== heroCam ? c.cam : null, rng, turn); raw.push(prev); }
    else if (s.beat === 'how') raw.push(wideCam(heroCam));
    else raw.push(endCam(inp.place));
  }
  for (let i = 1; i < raw.length; i++) raw[i] = [raw[i][0], raw[i][1], raw[i][2], heroCam[3], raw[i][4]];
  // The zoom changes twice in the story, whichever steps a cut keeps: in, into the reveal; out, in the clip's fly-out.
  // Before the reveal every step stands at the context's zoom, after it at the reveal's; the other moves are the
  // centre, pitch and bearing.
  const at = arc.findIndex((s) => s.beat === 'reveal'), zIn = ctx[2], zOut = climax[2];
  for (let i = 0; i < raw.length; i++) if (i !== at) { const z = i < at ? zIn : zOut; raw[i] = [raw[i][0], raw[i][1], z, raw[i][3], pitchCap(z, raw[i][4])]; }
  // a step that stands where the one before stood moves its centre sideways (about 330 m), the way of the story's turn
  const side = (c: Cam, k: number): Cam => { const b = ((c[3] + 90 * turn) * Math.PI) / 180, m = 0.003 * k; return [c[0] + (m * Math.sin(b)) / Math.cos((c[1] * Math.PI) / 180), c[1] + m * Math.cos(b), c[2], c[3], c[4]]; };
  for (let i = 1; i < raw.length; i++) if (!camChanged(raw[i - 1], raw[i])) raw[i] = side(raw[i], 1);
  const cams = limitTurns(raw.map(tidy));

  // 7. the texts and the steps
  const story = clone(inp.layouts.base) as Record<string, unknown>;
  const placeShort = inp.place.id.split('-')[0];
  const lines: GenMeta['lines'] = [];
  const used: string[] = [hero.id];
  const slots = (extra: Record<string, Txt | undefined> = {}) => ({ title, place: placeName, ...extra });
  const question: Txt = words.question;
  const heroCredits = creditsOf(inp.place, hero.layer);

  let widerSeen = 0;
  const steps = arc.map((s, i) => {
    const k = inp.layouts.skeletons[s.layout];
    if (!k) throw new Error(`no layout template ${s.layout}`);
    if (k.story) merge(story, k.story);
    const st = clone(k.step) as Record<string, unknown>;
    st.cam = cams[i]; st.duration = durations[i]; st.ease = 'camera';
    const say = (t: Txt) => { st.text = t; st.short = [{ at: LINE_AT, text: t }]; };
    if (s.beat === 'question') {
      st.modules = []; st.credits = heroCredits; say(question);
    } else if (s.beat === 'context') {
      st.modules = [hero.module]; st.credits = heroCredits;
      st.chapter = rng.pick(P.CONTEXT_CHAPTER);
      // the whole of a part, else the layer's own count, when admitted with a known honesty
      const w = pin ? (pin.context ? pinned(pin.context) : undefined) : hero.whole ? admitted.get(`${hero.whole.layer}.${hero.whole.key}`) : admitted.get(`${hero.layer}.count`);
      // a rewrite says what the published story said, whatever its honesty
      const ok = w && (pin || w.honesty !== 'unknown') && w.id !== hero.id;
      const authorCtx = ok && pin ? authorLine(w!, inp, admitted) : null;
      if (ok) { used.push(w!.id); lines.push({ step: i, from: authorCtx ? 'author' : 'template', fact: w!.id }); }
      say(ok ? authorOnly(w!, authorCtx, i, () => line(rng, P.CONTEXT_LINE_FIG, slots({ fig: figOf(w!.layer, w!.key, w!.unit) }), isModelled(w!))) : line(rng, P.CONTEXT_LINE, slots()));
      // no orbit (`hold`) here: the flight that follows turns the bearing back; the seed's draw is kept so the other
      // choices stay the same for a seed
      rng.range(15, 25, 1);
    } else if (s.beat === 'reveal') {
      st.modules = [hero.module]; st.credits = heroCredits;
      st.chapter = rng.pick(P.REVEAL_CHAPTER[hero.kind]);
      if (heroEffect) st.fx = { ...((st.fx as Record<string, unknown>) ?? {}), [heroEffect.fx]: effectObj };
      if (sk) {
        const axis = P.AXIS[seriesKindOf(inp, hero)] ?? P.AXIS.ordered;
        const ct = chartText(hero, sk, axis), headline = ct.headline, dek = ct.dek;
        // clock-run has no chart zone (the clock is its card); map-chart-card carries the chart, its headline and dek
        if (s.layout !== 'clock-run') { st.chart = hero.series; st.chartHeadline = headline; st.chartDek = dek; }
        say(ct.line);
        if (s.layout === 'clock-run') { const t = timeOf(hero); st.t = shiftT(t, -6); st.t2 = shiftT(t, 3); }
        lines.push({ step: i, from: 'template', fact: hero.id });
      } else {
        const fk = hero.kind as 'count' | 'share' | 'measure' | 'part-of';
        const u = P.UNIT_WORDS[hero.unit ?? 'pcs'] ?? P.UNIT_WORDS.pcs;
        // number-reveal has no line zone (T, F + u): the figure's label carries the modelled mark on screen (G3)
        const label = isModelled(hero) ? { en: `${title.en}, estimated`, ro: `${title.ro}, estimat` } : title;
        st.figure = { value: ph(`${hero.layer}.${hero.key}`), unit: { en: u.en.trim(), ro: u.ro.trim() }, label };
        const authorText = authorLine(hero, inp, admitted);
        const whole = hero.whole ? figOf(hero.whole.layer, hero.whole.key, unitOf(hero.whole.key)) : undefined;
        say(authorOnly(hero, authorText, i, () => line(rng, P.FIGURE_LINE[fk], slots({ fig: figOf(hero.layer, hero.key, hero.unit), whole }), isModelled(hero))));
        delete st.short;   // the sentence stays the step's text in the app
        lines.push({ step: i, from: authorText ? 'author' : 'template', fact: hero.id });
      }
    } else if (s.beat === 'compare') {
      const c = comps[arc.slice(0, i).filter((x) => x.beat === 'compare').length];
      st.modules = [c?.module ?? hero.module]; st.credits = creditsOf(inp.place, c?.layer ?? hero.layer);
      if (!c) {
        const ch = rng.pick(P.COMPARE_WIDER_CHAPTER), ln = line(rng, P.COMPARE_WIDER_LINE, slots());
        // a rewrite with two wider looks says each once (the seed's draws kept, so a seed is the same story elsewhere)
        const k = pin ? widerSeen++ : -1;
        st.chapter = k >= 0 ? P.COMPARE_WIDER_CHAPTER[k % P.COMPARE_WIDER_CHAPTER.length] : ch;
        say(k >= 0 ? P.fill(P.COMPARE_WIDER_LINE[k % P.COMPARE_WIDER_LINE.length], slots()) : ln);
      } else if (c.series) {
        const ck = c.kind as SeriesKind, axis = P.AXIS[seriesKindOf(inp, c)] ?? P.AXIS.ordered;
        st.chapter = rng.pick(P.COMPARE_CHAPTER);
        const ct = chartText(c, ck, axis);
        st.chart = c.series; st.chartHeadline = ct.headline; st.chartDek = ct.dek;
        say(ct.line);
        used.push(c.id); lines.push({ step: i, from: 'template', fact: c.id });
      } else {
        st.chapter = rng.pick(P.COMPARE_CHAPTER);
        const authorText = authorLine(c, inp, admitted);
        const whole = c.whole ? figOf(c.whole.layer, c.whole.key, unitOf(c.whole.key)) : undefined;
        say(authorOnly(c, authorText, i, () => line(rng, P.FIGURE_LINE[c.kind as 'count' | 'share' | 'measure' | 'part-of'], slots({ fig: figOf(c.layer, c.key, c.unit), whole }), isModelled(c))));
        used.push(c.id); lines.push({ step: i, from: authorText ? 'author' : 'template', fact: c.id });
      }
    } else if (s.beat === 'how') {
      const q = quality!;
      st.modules = [hero.module]; st.credits = heroCredits;
      st.chapter = rng.pick(P.QUALITY_CHAPTER);
      say(line(rng, /unknown/.test(q.key) ? P.UNKNOWN_LINE : P.QUALITY_LINE, slots({ fig: figOf(q.layer, q.key, q.unit) }), isModelled(q)));
      used.push(q.id); lines.push({ step: i, from: 'template', fact: q.id });
    } else {
      st.modules = []; st.credits = heroCredits;
      const drawnEnd = rng.pick(P.END_QUESTION), end = pin?.end ?? drawnEnd;
      const src = hero.source.trim();
      const sourceOk = src && !/\d/.test(src) && !/TODO/.test(src) && src.split(/\s+/).length <= 6 && !/[\u2013\u2014]/.test(src);
      const extracted = { en: ph(`${hero.layer}.extracted`), ro: ph(`${hero.layer}.extracted`) };
      const dek = sourceOk ? P.fill(rng.pick(P.END_DEK), { source: { en: src, ro: src }, extracted }) : P.fill(P.END_DEK_NO_SOURCE[0], { extracted });
      st.kitCard = { kind: 'takeaway', headline: end, dek, at: 1.5 };
      st.text = end;
      delete st.short;
    }
    return st;
  });

  story.id = `00-gen-${placeShort}-${seed}`;
  story.day = 0;
  story.challenge = title.en;
  story.place = inp.place.id;
  story.title = question;
  // The story's about text (the schema's `objective`, shown under the story) ends with the about line
  const about = inp.aboutLine === undefined ? defaults.aboutLine : inp.aboutLine, obj = P.fill(P.OBJECTIVE[0], slots());
  story.objective = about ? { en: `${obj.en} ${about.en}`, ro: `${obj.ro} ${about.ro}` } : obj;
  story.theme = theme;
  story.modules = [...new Set(steps.flatMap((st) => (st.modules as string[]) ?? []))];
  story.t = timeOf(hero);
  story.cover = { step: 0, at: 0.5, text: question, dek: P.fill(rng.pick(P.COVER_DEK), slots()), eyebrow: { en: `MapTheClouds · ${placeName.en}`, ro: `MapTheClouds · ${placeName.ro}` } };
  story.steps = steps;

  const meta: GenMeta = {
    seed, manifestDigest: inp.manifestDigest, version: GENERATOR_VERSION, facts: [...new Set(used)], hero: hero.id, heroScore: heroS.parts.score,
    theme, layouts: arc.map((s) => s.layout), climax: Number(climaxShare(arc, durations).toFixed(3)), lines, heroEffect,
  };
  return { story, meta, problems: [...genProblems(story, arc, durations, cams), ...pinProblems] };
}

// ---- the engine's own gates (G4, G5, G6, G10; G2, G3 and the texts are the app's lints, run by the tests and the CLI) ----

const CAMPAIGN = /30\s*Day\s*Map\s*Challenge|#30DMC|\bDay\s+\d+\s*\/\s*30\b|\bZiua\s+\d+\s*\/\s*30\b|\bDay\s+\d+\s+of\s+30\b/i;

export function genProblems(story: Record<string, unknown>, arc: ArcStep[], durations: number[], cams: Cam[]): string[] {
  const p = [...arcProblems(arc, durations), ...motionProblems(cams)];
  const steps = story.steps as Record<string, unknown>[];
  const own = new Set((story.modules as string[]) ?? []);
  steps.forEach((st, i) => {
    // G6: state, not reload: the step's modules a subset of the story's, no theme, no projection per step
    for (const m of (st.modules as string[] | undefined) ?? []) if (!own.has(m)) p.push(`G6: step ${i + 1} module ${m} not in the story's modules`);
    if ('theme' in st) p.push(`G6: step ${i + 1} sets a theme`);
    if ('projection' in st) p.push(`G6: step ${i + 1} sets a projection`);
  });
  if ('projection' in story) p.push('G6: the story sets a projection');
  if (story.day !== 0) p.push(`G10: day ${String(story.day)} (0)`);
  const texts = JSON.stringify({ ...story, clip: undefined });
  if (CAMPAIGN.test(texts)) p.push(`A campaign word: ${CAMPAIGN.exec(texts)![0]}`);
  const last = steps[steps.length - 1] as { text?: Txt; kitCard?: { headline?: Txt } };
  if (!last?.text?.en.trim().endsWith('?') || !last.text.ro.trim().endsWith('?')) p.push('G10: the end is not a question back to the viewer');
  // G3: a modelled figure said with "Estimated" on its step (checked again on the written texts by the CLI)
  return p;
}

/** The engine's facts per step are in meta; this helper says whether two results tell the same story (spec 1.3: the
 *  set of facts differs). */
export const storyKey = (m: GenMeta) => [...m.facts].sort().join('|');

/** For the tests: the series kinds a fact can be. */
export const isSeriesKind = (k: string): k is SeriesKind => SERIES_KINDS.has(k);
