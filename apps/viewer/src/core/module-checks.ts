import type { LayerSpecification } from 'maplibre-gl';
import type { Manifest } from '@orizont3d/data/manifest';
import type { OdModule } from './module';
import type { Place, Theme } from './types';

export interface SourceInput {
  /** A key of place.json `sources`. */
  id: string;
  /** Required: the module is not drawn without it. Optional: its layers are skipped when the place lacks it. */
  required: boolean;
  /** The feature properties the module's layers read (`get` / `has` in filters and paint), checked on a sample of the
   *  file when it is a GeoJSON; a tiled or raster source is not read (SKIP). */
  fields?: string[];
}

export interface ModuleContract {
  module: string;
  level: 'complete' | 'minimal';
  /** What a minimal contract still lacks (counted). */
  todo?: string;
  inputs: {
    sources: SourceInput[];
    /** Manifest entries (data/<place>/manifest.json, keyed by source id) the module's counts and credits read. */
    manifest: string[];
    /** Stats keys read from a manifest entry (`headline`, the insight): { entry: [key, ...] }. */
    manifestStats?: Record<string, string[]>;
    /** Theme fx families the module reads (fxOf(theme).<key>). */
    fx?: string[];
  };
  outputs: {
    /** The layer ids `layers(theme)` gives (without the `od:` prefix the map adds). */
    layers: string[];
    /** At least this many legend swatches. */
    legend: number;
  };
}

export const defineChecks = (c: ModuleContract): ModuleContract => c;

export type CheckStatus = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';
export interface ModuleFinding { module: string; rule: string; status: CheckStatus; detail: string; source?: string }

export interface ModuleCheckContext {
  place: Place;
  /** null = the place has no manifest (or it did not load). */
  manifest: Manifest | null;
  mod?: OdModule;
  theme?: Theme;
  /** Whether a local data file exists; undefined = not known here (no file check). */
  exists?: (url: string) => boolean | undefined;
  /** The property names seen in a sample of a GeoJSON source, and whether the whole file was read; undefined = not read. */
  fields?: (sourceId: string, url: string) => { keys: Set<string>; whole: boolean; features: number } | undefined;
  /** The fx values of the theme (fxOf(theme)), for the fx inputs. */
  fx?: Record<string, unknown>;
}

const isLocal = (url: string) => !/^https?:/.test(url);
const layerSource = (l: LayerSpecification) => ('source' in l && typeof l.source === 'string' ? l.source : undefined);

/** The rules on one module in one place. Pure: the caller says what it could look at (files, fields). */
export function checkModule(c: ModuleContract, ctx: ModuleCheckContext): ModuleFinding[] {
  const out: ModuleFinding[] = [];
  const f = (rule: string, status: CheckStatus, detail: string, source?: string) => out.push({ module: c.module, rule, status, detail, ...(source ? { source } : {}) });
  const { place, mod } = ctx;

  // MC-CONTRACT: the contract says the same sources as the module (a module changed without its contract = FAIL)
  if (mod) {
    const req = c.inputs.sources.filter((s) => s.required).map((s) => s.id).sort().join(',');
    const opt = c.inputs.sources.filter((s) => !s.required).map((s) => s.id).sort().join(',');
    const mReq = [...mod.requires].sort().join(','), mOpt = [...(mod.optional ?? [])].sort().join(',');
    if (mod.id !== c.module) f('MC-CONTRACT', 'FAIL', `checks.ts names ${c.module}, the module is ${mod.id}`);
    else if (req !== mReq || opt !== mOpt) f('MC-CONTRACT', 'FAIL', `sources drift: contract requires [${req}] optional [${opt}], module requires [${mReq}] optional [${mOpt}]`);
    else f('MC-CONTRACT', 'PASS', `${c.level} contract matches the module's sources`);
  }

  // MC-SOURCES / MC-FILES / MC-FIELDS, per source
  for (const s of c.inputs.sources) {
    const decl = place.sources[s.id];
    if (!decl) {
      if (s.required) f('MC-SOURCES', 'FAIL', `required source ${s.id} is not declared in places/${place.id}/place.json`, s.id);
      else f('MC-SOURCES', 'PASS', `optional source ${s.id} not in this place: its layers are not drawn`, s.id);
      continue;
    }
    if (!isLocal(decl.url) || decl.kind === 'arcgis') { f('MC-FILES', 'SKIP', `${s.id}: remote (${decl.kind}), read live`, s.id); continue; }
    const there = ctx.exists?.(decl.url);
    if (there === false) {
      // a required file missing = the layer cannot be drawn; an optional one = its layers silently skipped: both said
      f('MC-FILES', 'FAIL', `${s.id}: ${decl.url} missing${s.required ? '' : ' (optional: its layers would be skipped without a word)'}`, s.id);
      continue;
    }
    if (there === true) f('MC-FILES', 'PASS', `${s.id}: ${decl.url}`, s.id);
    if (!s.fields?.length) continue;
    if (decl.kind !== 'geojson') { f('MC-FIELDS', 'SKIP', `${s.id}: ${decl.kind} not read here (fields ${s.fields.join(', ')})`, s.id); continue; }
    const seen = there === true ? ctx.fields?.(s.id, decl.url) : undefined;
    if (!seen) { f('MC-FIELDS', 'SKIP', `${s.id}: not read`, s.id); continue; }
    // an empty file is a state, not an error (no weather warning issued today): nothing to draw, said as PASS
    if (!seen.features) { f('MC-FIELDS', 'PASS', `${s.id}: ${decl.url} is empty now (an empty state, nothing to draw)`, s.id); continue; }
    const absent = s.fields.filter((k) => !seen.keys.has(k));
    if (!absent.length) f('MC-FIELDS', 'PASS', `${s.id}: ${s.fields.join(', ')} present (${seen.features} features read)`, s.id);
    else if (seen.whole) f('MC-FIELDS', 'FAIL', `${s.id}: ${absent.join(', ')} in no feature of ${decl.url} (${seen.features} features): the layer reads them`, s.id);
    else f('MC-FIELDS', 'WARN', `${s.id}: ${absent.join(', ')} not seen in the first ${seen.features} features of ${decl.url}`, s.id);
  }

  // MC-MANIFEST: the entries the counts, credits and headline read; null over wrong, but a missing entry is said
  for (const key of c.inputs.manifest) {
    if (!place.sources[key]) continue;   // a source this place does not have: MC-SOURCES said it
    const e = ctx.manifest?.[key];
    if (!ctx.manifest) { f('MC-MANIFEST', 'FAIL', `no data/${place.id}/manifest.json: the counts of ${key} cannot be read`, key); continue; }
    const want = c.inputs.manifestStats?.[key] ?? [];
    // no entry: the layer still draws, but its count, date and source are not in the cartouche (WARN); stats the
    // module reads from an absent entry are a FAIL
    if (!e) { f('MC-MANIFEST', want.length ? 'FAIL' : 'WARN', `data/${place.id}/manifest.json has no entry ${key}${want.length ? ` (the module reads ${want.join(', ')})` : ': no count, date or source for it in the cartouche'}`, key); continue; }
    const lost = want.filter((k) => !(k in (e.stats ?? {})));
    if (lost.length) f('MC-MANIFEST', 'FAIL', `${key}: stats ${lost.join(', ')} absent from the manifest entry`, key);
    else f('MC-MANIFEST', 'PASS', `${key}: entry present${want.length ? ` with ${want.join(', ')}` : ''} (count ${e.count})`, key);
  }

  // MC-FX: the theme's fx families the module reads exist (fxOf fills the defaults, so a miss is a renamed family)
  if (ctx.fx) for (const k of c.inputs.fx ?? []) if (!(k in ctx.fx)) f('MC-FX', 'FAIL', `fx.${k} read by the module is not an fx family`);

  // MC-LAYERS / MC-LEGEND: the outputs
  if (mod && ctx.theme) {
    let layers: LayerSpecification[] = [];
    try { layers = mod.layers(ctx.theme); } catch (e) { f('MC-LAYERS', 'FAIL', `layers(theme) threw: ${String(e).slice(0, 160)}`); }
    const ids = new Set(layers.map((l) => l.id));
    const lost = c.outputs.layers.filter((id) => !ids.has(id));
    const known = new Set([...mod.requires, ...(mod.optional ?? [])]);
    const orphan = layers.filter((l) => { const s = layerSource(l); return s !== undefined && !known.has(s); });
    if (lost.length) f('MC-LAYERS', 'FAIL', `layers declared and not given: ${lost.join(', ')}`);
    if (orphan.length) f('MC-LAYERS', 'FAIL', `layers on a source the module neither requires nor lists as optional (never drawn): ${orphan.map((l) => `${l.id} <- ${layerSource(l)}`).join(', ')}`);
    if (!lost.length && !orphan.length && layers.length) f('MC-LAYERS', 'PASS', `${layers.length} layers`);
    if (!layers.length && c.outputs.layers.length === 0 && !lost.length) f('MC-LAYERS', 'PASS', 'no map layer (a list, an effect or a card)');
    let legend = 0;
    try { legend = mod.legend(ctx.theme, undefined, place).length; } catch (e) { f('MC-LEGEND', 'FAIL', `legend(theme) threw: ${String(e).slice(0, 160)}`); legend = -1; }
    if (legend >= 0) f('MC-LEGEND', legend >= c.outputs.legend ? 'PASS' : 'FAIL', `${legend} swatches (at least ${c.outputs.legend})`);
  }

  if (c.level === 'minimal') f('MC-LEVEL', 'SKIP', `minimal contract: ${c.todo ?? 'TODO'}`);
  return out;
}

/** The module cannot be shown from its data here: a required source undeclared or its file missing, or the manifest
 *  stats it reads absent. What the app says over the map as "Data unavailable". */
export const unavailable = (fs: ModuleFinding[]): ModuleFinding[] =>
  fs.filter((x) => x.status === 'FAIL' && (x.rule === 'MC-SOURCES' || x.rule === 'MC-MANIFEST' || (x.rule === 'MC-FILES' && !/optional/.test(x.detail))));
// (MC-MANIFEST is a FAIL only when the module reads stats from the entry: its headline cannot be said)

/** The property names in a GeoJSON text sample: every `"properties": {...}` object parsed, up to `max` features. */
export function sampleFields(text: string, max = 2000): { keys: Set<string>; features: number } {
  const keys = new Set<string>();
  let n = 0, i = 0;
  const re = /"properties"\s*:\s*\{/g;
  while (n < max) {
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) break;
    const start = m.index + m[0].length - 1;
    let depth = 0, inStr = false, j = start;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (inStr) { if (ch === '\\') j++; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) break;
    }
    if (j >= text.length) break;   // a cut object at the end of the sample
    try { for (const k of Object.keys(JSON.parse(text.slice(start, j + 1)) as object)) keys.add(k); n++; } catch { /* not an object: skipped */ }
    i = j + 1;
  }
  return { keys, features: n };
}

/** The feature properties a layer list reads: `["get", k]` and `["has", k]` anywhere in it (filters, paint, layout).
 *  The cluster's own properties are left out. Used by the generator and its test. */
export function fieldsRead(layers: LayerSpecification[]): Record<string, string[]> {
  const CLUSTER = new Set(['point_count', 'point_count_abbreviated', 'cluster', 'cluster_id']);
  const by: Record<string, Set<string>> = {};
  const walk = (v: unknown, add: (k: string) => void) => {
    if (!Array.isArray(v)) { if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, add); return; }
    // ["get", k] / ["has", k] with a literal key and no object argument (a `get` on a let-bound object is not a property)
    if ((v[0] === 'get' || v[0] === 'has') && typeof v[1] === 'string' && v.length === 2) add(v[1]);
    for (const x of v) walk(x, add);
  };
  for (const l of layers) {
    const s = layerSource(l);
    if (!s) continue;
    const set = (by[s] ??= new Set());
    const add = (k: string) => { if (!CLUSTER.has(k) && !k.startsWith('$')) set.add(k); };
    walk((l as { filter?: unknown }).filter, add);
    walk((l as { paint?: unknown }).paint, add);
    walk((l as { layout?: unknown }).layout, add);
  }
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, [...v].sort()]));
}
