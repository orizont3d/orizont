// The facts of a place, read from what the code already has (spec sect. 2.1): the place's manifest (the only source of
// figures), schemas/sources.json (the tier), the modules (`requires`: what draws a layer), the approved stories (the
// camera, the time, measured / modelled per cited key) and the place's own place.json / withheld.json.
// Pure: plain data in, plain data out; no browser, no Vite, no GPU, no clock, no file reads (scripts/story-facts.mts and
// the tests read the files). The exclusion gate G1 (spec 3.3) is applied here, every reason counted in `excluded`.
import type { Cam, Fact, FactKind, Honesty, Tier } from './fact';

// ---- inputs (the parts of each file this reads) ----

export interface ManifestSeriesLike { id: string; kind: string; form?: string; unit?: string | null; x: (number | string)[]; values: (number | null)[] }
export interface ManifestLayerLike { source?: string; license?: string; extracted?: string | null; count?: number | null; stats?: Record<string, unknown>; series?: ManifestSeriesLike[] }
export type ManifestLike = Record<string, ManifestLayerLike>;
export interface SourceLike { id: string; tier: string; places?: string[]; layers?: string[]; nonCommercial?: boolean }
export interface SourcesLike { sources: SourceLike[] }
export interface ModuleInfo { id: string; requires: string[]; appliesTo?: string[]; question?: { en: string; ro: string } | null; private?: boolean }
export interface StoryStepLike { cam?: unknown; t?: string; fx?: unknown; chart?: string; board?: { honesty?: string } | null; [k: string]: unknown }
export interface StoryLike { id: string; place: string; t?: string; steps: StoryStepLike[] }
export interface PlaceJsonLike { id?: string; type?: string; sources?: Record<string, unknown>; modules?: string[] }
export interface WithheldLike { layers?: Record<string, unknown> }
export interface Blocklist { exact: string[]; prefix: string[]; suffix: string[] }

export interface ExtractInput {
  place: string;
  manifest: ManifestLike;
  sources: SourcesLike;
  modules: ModuleInfo[];
  /** Every story; only those of `place` are read. */
  stories: StoryLike[];
  placeJson: PlaceJsonLike | null;
  withheld: WithheldLike | null;
  blocklist: Blocklist;
  /** The free (non-commercial) app: tier B admitted. False for a commercial output. */
  freeApp: boolean;
  rejected?: string[];
  /** A count of mapped objects on a tier-A layer reads as measured. */
  countOnTierAIsMeasured?: boolean;
  /** "Estimated" in a key's own sentence = modelled. */
  estimatedSentenceIsModelled?: boolean;
}

/** The overlay of layer -> registry source bindings (tier-map-applied.json) on sources.json. Each binding is added as
 *  an entry of its own, for that place only, at the source's own tier; sources.json is unchanged. */
export interface TierOverlay { places: Record<string, Record<string, string[]>> }
export function withTierOverlay(sources: SourcesLike, overlay: TierOverlay | null): SourcesLike {
  if (!overlay) return sources;
  const byId = new Map(sources.sources.map((s) => [s.id, s]));
  const added: SourceLike[] = [];
  for (const place of Object.keys(overlay.places).sort()) for (const layer of Object.keys(overlay.places[place]).sort()) for (const id of overlay.places[place][layer]) {
    const src = byId.get(id);
    if (src) added.push({ id, tier: src.tier, places: [place], layers: [layer], ...(src.nonCommercial ? { nonCommercial: true } : {}) });
  }
  return { ...sources, sources: [...sources.sources, ...added] };
}

// ---- outputs ----

export type ExclusionReason =
  | 'tier-D' | 'tier-D-transit' | 'tier-U' | 'tier-B-commercial'
  | 'value-null' | 'value-zero' | 'value-text' | 'value-object' | 'value-boolean' | 'year-key'
  | 'no-extracted' | 'blocklist' | 'series-short' | 'series-form' | 'series-no-ratio'
  | 'rejected' | 'withheld';
export const EXCLUSION_REASONS: readonly ExclusionReason[] = ['withheld', 'no-extracted', 'blocklist', 'value-null', 'value-text', 'value-object', 'value-boolean', 'value-zero', 'year-key', 'series-form', 'series-short', 'series-no-ratio', 'tier-D-transit', 'tier-D', 'tier-U', 'tier-B-commercial', 'rejected'];

export interface Excluded { id: string; layer: string; key: string; reason: ExclusionReason; /** The source ids a tier came from, or what the value was. */ detail?: string }
/** Where a fact's camera / time / honesty came from: the first citing step (story id, then step order). */
export interface StoryRef { story: string; step: number }
export interface Extraction { place: string; facts: Fact[]; excluded: Excluded[]; byReason: Record<ExclusionReason, number>; storyRefs: Record<string, StoryRef> }

// ---- rules ----

/** Spec 2.3: `mobility-day` (Cluj) is kept out of hosting (d6d190a85); its public-transport part is the CTP timetable,
 *  tier D. Excluded explicitly, whatever the registry says. */
export const EXPLICIT_D: Record<string, Record<string, RegExp>> = { 'cluj-napoca': { 'mobility-day': /^(transit_|feed_)/ } };
/** The series forms that need a choreography of their own, never a template (spec 3.3 item 5). */
const OWN_FORMS = new Set(['traces', 'radialTime', 'race']);
const TIER_ORDER: Tier[] = ['A', 'B', 'C', 'D', 'U'];

/** The unit from a key's suffix (spec 2.2); null when the key names none. */
const UNIT_SUFFIX: [RegExp, string][] = [
  [/_pct$/, '%'], [/_km2$/, 'km2'], [/_m2$/, 'm2'], [/_km$/, 'km'], [/_mm$/, 'mm'], [/_m$/, 'm'], [/_ha$/, 'ha'],
  [/_min$/, 'min'], [/_(h|hours)$/, 'h'], [/_s$/, 's'], [/_days$/, 'days'], [/_kmh$/, 'km/h'], [/_deg$/, 'deg'], [/_c$/, 'C'],
  [/_kwh$/, 'kWh'], [/_mwh$/, 'MWh'], [/_gwh$/, 'GWh'], [/_kwp$/, 'kWp'], [/_lei$/, 'lei'], [/(^|_)(n|count)$/, 'pcs'], [/^n_/, 'pcs'],
];
export function unitOf(key: string): string | null {
  for (const [re, u] of UNIT_SUFFIX) if (re.test(key)) return u;
  return null;
}
/** A data completeness key: the "how we know" fact, never a hero (spec 2.2, 3.2 V). */
export const isQualityKey = (key: string) => /^with_.+_pct$/.test(key) || /_src_pct$/.test(key) || /(^|_)unknown(_.+)?_pct$/.test(key);
const isYearKey = (key: string) => /(^|_)year$/.test(key);
const isCountKey = (key: string) => key === 'count' || /(^|_)(n|count)$/.test(key) || /^n_/.test(key);

export function blocked(key: string, b: Blocklist): boolean {
  return b.exact.includes(key) || b.prefix.some((p) => key.startsWith(p)) || b.suffix.some((s) => key.endsWith(s));
}

/** The worst tier of the registry entries that list the layer for this place (an entry with no `places` holds for
 *  every place); U when none does. Never guessed: the registry's `layers` is the only link (spec 2.3). */
export function tierOf(sources: SourcesLike, place: string, layer: string): { tier: Tier; ids: string[] } {
  const hits = sources.sources.filter((s) => (s.layers ?? []).includes(layer) && (!s.places || s.places.includes(place)));
  if (!hits.length) return { tier: 'U', ids: [] };
  const tiers = hits.map((s) => (TIER_ORDER.includes(s.tier as Tier) ? (s.tier as Tier) : 'U'));
  const tier = tiers.reduce((a, t) => (TIER_ORDER.indexOf(t) > TIER_ORDER.indexOf(a) ? t : a), 'A' as Tier);
  return { tier, ids: hits.map((s) => s.id).sort() };
}

// ---- the story index (spec 11.4 `storyIndex`) ----

export interface StoryCite { story: string; step: number; cam: Cam | null; t: string | null; honesty: Honesty | null; board: boolean; fx: unknown }
export interface StoryIndex { byKey: Map<string, StoryCite[]>; byLayer: Map<string, StoryCite[]>; bySeries: Map<string, StoryCite[]> }

const CITE = /\{([\w-]+)\.([\w-]+)\}/g;
/** The manifest keys one `{layer.key}` stands for: its rounding / fraction suffix stripped, both sides of `-over-` / `-minus-`. */
export function baseKeys(key: string): string[] {
  const two = /^(.+)-(over|minus)-(.+)$/.exec(key);
  if (two) return [...baseKeys(two[1]), ...baseKeys(two[3])];
  return [key.replace(/-frac$/, '').replace(/-[rd]\d+$/, '')];
}
function citesOf(v: unknown, out: Set<string>) {
  if (typeof v === 'string') { for (const m of v.matchAll(CITE)) for (const k of baseKeys(m[2])) out.add(`${m[1]}.${k}`); return; }
  if (Array.isArray(v)) { for (const x of v) citesOf(x, out); return; }
  if (v && typeof v === 'object') for (const x of Object.values(v)) citesOf(x, out);
}
const asCam = (c: unknown): Cam | null => (Array.isArray(c) && c.length === 5 && c.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (c.slice() as Cam) : null);
/** The words a step uses for a figure that is not measured (EN / RO): estimated, estimate, modelled, model, simulated,
 *  estimat, estimare, modelat, simulat. */
const ESTIMATED = /(^|[^\p{L}])(estimat\p{L}*|estimare\p{L}*|modell?ed|models?|modelat\p{L}*|simulat\p{L}*|simulated)(?!\p{L})/iu;
function saysEstimated(v: unknown): boolean {
  if (typeof v === 'string') return ESTIMATED.test(v.replace(CITE, ' '));
  if (Array.isArray(v)) return v.some(saysEstimated);
  if (v && typeof v === 'object') return Object.values(v).some(saysEstimated);
  return false;
}
/** The keys cited in a SENTENCE that says "Estimated" (the word marks the figures beside it, not the whole step). */
function estimatedKeys(v: unknown, out: Set<string>) {
  if (typeof v === 'string') { for (const sentence of v.split(/(?<=[.!?;])\s+/)) if (saysEstimated(sentence)) citesOf(sentence, out); return; }
  if (Array.isArray(v)) { for (const x of v) estimatedKeys(x, out); return; }
  if (v && typeof v === 'object') for (const x of Object.values(v)) estimatedKeys(x, out);
}
const asHonesty = (h: unknown): Honesty | null => (h === 'measured' || h === 'modelled' || h === 'mixed' ? h : null);

export function buildStoryIndex(stories: StoryLike[], place: string, estimatedIsModelled = true): StoryIndex {
  const byKey = new Map<string, StoryCite[]>(), byLayer = new Map<string, StoryCite[]>(), bySeries = new Map<string, StoryCite[]>();
  const push = (m: Map<string, StoryCite[]>, k: string, c: StoryCite) => { const a = m.get(k); if (a) a.push(c); else m.set(k, [c]); };
  const own = stories.filter((s) => s.place === place).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const s of own) {
    s.steps.forEach((st, i) => {
      const keys = new Set<string>();
      const { cam: _c, fx: _f, board: _b, ...texts } = st;
      citesOf(texts, keys);
      const board = asHonesty(st.board?.honesty);
      const est = new Set<string>();
      if (estimatedIsModelled) estimatedKeys(texts, est);
      const cite: StoryCite = { story: s.id, step: i, cam: asCam(st.cam), t: st.t ?? s.t ?? null, honesty: board, board: !!board, fx: st.fx ?? null };
      const layers = new Set<string>();
      for (const k of [...keys].sort()) { push(byKey, k, board || !est.has(k) ? cite : { ...cite, honesty: 'modelled' }); layers.add(k.split('.')[0]); }
      if (typeof st.chart === 'string' && st.chart.includes('.')) { push(bySeries, st.chart, board || !estimatedIsModelled || !saysEstimated(texts) ? cite : { ...cite, honesty: 'modelled' }); layers.add(st.chart.split('.')[0]); }
      for (const l of [...layers].sort()) push(byLayer, l, cite);
    });
  }
  return { byKey, byLayer, bySeries };
}

/** One honesty for many citing steps: the one they agree on, 'mixed' when they differ, null when none says. */
export function honestyOf(cites: StoryCite[] | undefined): Honesty | null {
  const hs = [...new Set((cites ?? []).map((c) => c.honesty).filter((h): h is Honesty => !!h))];
  return hs.length === 0 ? null : hs.length === 1 ? hs[0] : 'mixed';
}

// ---- the module that draws a layer ----

/** The module drawing `layer` here: every source it requires is in the place, its kind of place fits. Preferred: on
 *  the place's own module list, public over private, fewer requirements, then the id. */
export function moduleFor(layer: string, modules: ModuleInfo[], place: PlaceJsonLike | null, manifest: ManifestLike): string | null {
  const has = (s: string) => !!place?.sources?.[s] || s in manifest;
  const ok = modules.filter((m) => m.requires.includes(layer) && m.requires.every(has) && (!m.appliesTo || !place?.type || m.appliesTo.includes(place.type)));
  if (!ok.length) return null;
  const listed = new Set(place?.modules ?? []);
  ok.sort((a, b) => Number(listed.has(b.id)) - Number(listed.has(a.id)) || Number(!!a.private) - Number(!!b.private) || a.requires.length - b.requires.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return ok[0].id;
}

// ---- the facts ----

/** Fixed decimals for every derived number, so the output is byte-identical across runs and machines. */
export const fix = (n: number, d = 3) => Number(n.toFixed(d));
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const hourOf = (x: number | string) => { const h = typeof x === 'number' ? x : Number.parseInt(String(x), 10); return Number.isInteger(h) && h >= 0 && h <= 24 ? h : null; };

/** A whole on the same layer for a part (`loud_km` of `total_km`): `total_<unit>` or `<unit>_total`. */
function wholeOf(key: string, stats: Record<string, unknown>): string | null {
  const m = /^(.+)_([a-z0-9]+)$/.exec(key);
  if (!m || m[1] === 'total') return null;
  for (const w of [`total_${m[2]}`, `${m[2]}_total`]) if (w !== key && typeof stats[w] === 'number' && (stats[w] as number) > 0) return w;
  return null;
}

/** The value a series fact is scored on (spec 3.2 R), never shown: peak / median, top / second, last / first, max - min. */
function seriesFact(s: ManifestSeriesLike): { kind: FactKind; suffix: string; value: number | null; hour: number | null; zero: boolean } {
  const pts = s.values.map((v, i) => ({ v, x: s.x[i] })).filter((p): p is { v: number; x: number | string } => typeof p.v === 'number' && Number.isFinite(p.v));
  const vs = pts.map((p) => p.v), max = Math.max(...vs), min = Math.min(...vs);
  const zero = vs.every((v) => v === 0);
  if (s.kind === 'hours') {
    const i = vs.indexOf(max), med = median(vs);
    return { kind: 'series-peak', suffix: 'peak', value: med > 0 ? max / med : max > 0 ? 99 : null, hour: hourOf(pts[i].x), zero };
  }
  if (s.kind === 'years') {
    const a = vs[0], b = vs[vs.length - 1];
    return { kind: 'series-trend', suffix: 'trend', value: a > 0 ? b / a : null, hour: null, zero };
  }
  if (s.kind === 'categories') {
    const d = [...vs].sort((x, y) => y - x);
    return { kind: 'series-top', suffix: 'top', value: d[1] > 0 ? d[0] / d[1] : d[0] > 0 ? 99 : null, hour: null, zero };
  }
  return { kind: 'series-spread', suffix: 'spread', value: max - min, hour: null, zero };
}

export function extractFacts(input: ExtractInput): Extraction {
  const { place, manifest, sources, modules, stories, placeJson, withheld, blocklist, freeApp } = input;
  const index = buildStoryIndex(stories, place, input.estimatedSentenceIsModelled ?? true);
  const rejected = new Set(input.rejected ?? []);
  const facts: Fact[] = [], excluded: Excluded[] = [], storyRefs: Record<string, StoryRef> = {};
  const withheldLayers = new Set(Object.keys(withheld?.layers ?? {}));
  const explicitD = EXPLICIT_D[place] ?? {};

  const tierGate = (layer: string, key: string): { tier: Tier; ids: string[]; reason: ExclusionReason | null } => {
    const t = tierOf(sources, place, layer);
    if (explicitD[layer]?.test(key)) return { ...t, tier: 'D', reason: 'tier-D-transit' };
    if (t.tier === 'D') return { ...t, reason: 'tier-D' };
    if (t.tier === 'U') return { ...t, reason: 'tier-U' };
    if (t.tier === 'B' && !freeApp) return { ...t, reason: 'tier-B-commercial' };
    return { ...t, reason: null };
  };
  const pick = (cites: StoryCite[] | undefined) => cites?.find((c) => c.cam) ?? cites?.[0] ?? null;

  for (const layer of Object.keys(manifest).sort()) {
    const e = manifest[layer] ?? {};
    const stats = (e.stats && typeof e.stats === 'object' ? e.stats : {}) as Record<string, unknown>;
    const module = moduleFor(layer, modules, placeJson, manifest);
    const layerCites = index.byLayer.get(layer);
    const layerHonesty = honestyOf(layerCites);
    const extracted = typeof e.extracted === 'string' && e.extracted.trim() ? e.extracted : null;

    // The layer's own count is a fact too ({layer.count}), unless a stat of that name is already there.
    const entries: [string, unknown][] = Object.keys(stats).sort().map((k) => [k, stats[k]]);
    if (!('count' in stats) && e.count !== undefined) entries.push(['count', e.count]);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const common = (key: string): ExclusionReason | null => {
      if (withheldLayers.has(layer)) return 'withheld';
      if (!extracted) return 'no-extracted';
      if (blocked(key, blocklist)) return 'blocklist';
      if (rejected.has(`${layer}.${key}`)) return 'rejected';
      return null;
    };

    for (const [key, v] of entries) {
      const id = `${place}:${layer}.${key}`;
      const out = (reason: ExclusionReason, detail?: string) => excluded.push({ id, layer, key, reason, ...(detail ? { detail } : {}) });
      const c = common(key);
      if (c) { out(c); continue; }
      if (v === null || v === undefined) { out('value-null'); continue; }
      if (typeof v === 'boolean') { out('value-boolean'); continue; }
      if (typeof v === 'string') { out('value-text'); continue; }
      if (typeof v === 'object') { out('value-object'); continue; }
      if (typeof v !== 'number' || !Number.isFinite(v)) { out('value-text'); continue; }
      if (v === 0) { out('value-zero'); continue; }
      if (isYearKey(key)) { out('year-key'); continue; }
      const tg = tierGate(layer, key);
      if (tg.reason) { out(tg.reason, tg.ids.join(',') || undefined); continue; }

      const quality = isQualityKey(key);
      const whole = quality ? null : wholeOf(key, stats);
      const kind: FactKind = whole ? 'part-of' : isCountKey(key) ? 'count' : unitOf(key) === '%' ? 'share' : 'measure';
      const value = whole ? fix((v / (stats[whole] as number)) * 100) : v;
      const keyCites = index.byKey.get(`${layer}.${key}`);
      const src = pick(keyCites) ?? pick(layerCites);
      // A count of mapped objects on a tier-A layer is a measurement of the map (only counts, only A)
      const counted = kind === 'count' && tg.tier === 'A' && (input.countOnTierAIsMeasured ?? false) ? 'measured' : 'unknown';
      const honesty = honestyOf(keyCites) ?? layerHonesty ?? counted;
      facts.push({
        id, place, layer, key, kind, value, unit: unitOf(key), ...(whole ? { whole: { layer, key: whole } } : {}),
        module, cam: src?.cam ?? null, t: src?.t ?? null,
        source: e.source ?? '', license: e.license ?? '', extracted, tier: tg.tier, honesty, quality,
      });
      if (src) storyRefs[id] = { story: src.story, step: src.step };
    }

    const series = [...(e.series ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const s of series) {
      const sf = s.kind === 'race' || OWN_FORMS.has(s.form ?? '') ? null : seriesFact(s);
      const id = `${place}:${layer}.${s.id}#${sf?.suffix ?? 'series'}`;
      const out = (reason: ExclusionReason, detail?: string) => excluded.push({ id, layer, key: s.id, reason, ...(detail ? { detail } : {}) });
      const c = common(s.id);
      if (c) { out(c); continue; }
      if (!sf) { out('series-form', s.form ?? s.kind); continue; }
      const n = (s.values ?? []).filter((x) => typeof x === 'number' && Number.isFinite(x)).length;
      if (n < 3) { out('series-short', String(n)); continue; }
      if (sf.zero) { out('value-zero'); continue; }
      if (sf.value === null) { out('series-no-ratio'); continue; }
      // A flat series (no spread) or a fall to nothing: the value G1 needs is 0.
      if (fix(sf.value) === 0) { out('value-zero'); continue; }
      const tg = tierGate(layer, s.id);
      if (tg.reason) { out(tg.reason, tg.ids.join(',') || undefined); continue; }

      const ref = `${layer}.${s.id}`;
      const cites = index.bySeries.get(ref);
      const src = pick(cites) ?? pick(layerCites);
      const honesty = honestyOf(cites) ?? layerHonesty ?? 'unknown';
      // An 'hours' series: the step's time is the peak hour, on the source story's day when there is one.
      const t = sf.hour === null ? src?.t ?? null : `${src?.t && /^\d{4}-\d{2}-\d{2}/.test(src.t) ? src.t.slice(0, 10) + 'T' : ''}${String(sf.hour).padStart(2, '0')}:00`;
      facts.push({
        id, place, layer, key: s.id, kind: sf.kind, value: fix(sf.value), unit: s.unit ?? null, series: ref,
        module, cam: src?.cam ?? null, t,
        source: e.source ?? '', license: e.license ?? '', extracted, tier: tg.tier, honesty, quality: false,
      });
      if (src) storyRefs[id] = { story: src.story, step: src.step };
    }
  }

  const byReason = Object.fromEntries(EXCLUSION_REASONS.map((r) => [r, 0])) as Record<ExclusionReason, number>;
  for (const x of excluded) byReason[x.reason]++;
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { place, facts: facts.sort(byId), excluded: excluded.sort(byId), byReason, storyRefs };
}

/** Gate G1 on one admitted fact (spec 6): tier A / B / C, a non-zero number, `extracted` present, not withheld, not
 *  blocklisted. Returns the broken rules (empty = passes). */
export function g1Problems(f: Fact, ctx: { withheld: WithheldLike | null; blocklist: Blocklist; freeApp: boolean }): string[] {
  const p: string[] = [];
  if (!(f.tier === 'A' || f.tier === 'C' || (f.tier === 'B' && ctx.freeApp))) p.push(`tier ${f.tier}`);
  if (typeof f.value !== 'number' || !Number.isFinite(f.value) || f.value === 0) p.push('value');
  if (!f.extracted) p.push('extracted');
  if (f.layer in (ctx.withheld?.layers ?? {})) p.push('withheld');
  if (!f.series && blocked(f.key, ctx.blocklist)) p.push('blocklist');
  if (!f.series && isYearKey(f.key)) p.push('year-key');
  return p;
}
