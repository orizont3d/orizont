// General: how a template binds its figures to a place's data (a figure only as `{layer.key}`, only when the data has
// it and its source passes the licence gate; otherwise "No data here: <reason>"). Its imports were already Core's. The
// kit of the day templates (the 30 days of the Cluj-Napoca series, for any place). What this kit adds is the binding
// to the place's data:
//   - a figure reaches a text only as `{layer.key}` (filled at run time from the place's manifest, packages/data
//     fillNumbers), never as a number typed or computed here;
//   - it is cited only when the place's manifest has it AND the layer's source passes the licence gate: the registry
//     (schemas/sources.json) says which sources stand behind the layer for this place, core/licence/gate.ts decides, and
//     the place itself must credit one of them (place.json `credits`), because that is what the screen shows;
//   - otherwise the text says "No data here: <reason>" and the absence is listed. Null over wrong.
// Pure: plain data in, plain data out; no file reads, no browser, no clock.
import type { Story } from '../stories';
import { de } from '../access-describe';
import { gate } from '../licence/gate';
import { indexRegistry, type SourceRegistry } from '../licence/registry';
import type { SourcesFile, Use } from '../licence/types';
import { tierOf, type ManifestLike, type SourcesLike } from '../story-gen/extract';
import { L, placeProblem, type OptIn, type TemplatePlace, type Text } from './common';

export interface DayPlace extends TemplatePlace { credits?: Record<string, { text?: string; license?: string; tier?: string }> }

/** Where the story goes out, for the licence gate. A story becomes a clip, so the default is the image export: tier A
 *  and C pass, B passes with its mark, D is stopped. One place to change it (DEFAULTURI). */
export const DAY_USE: Use = 'export-png';

export interface DayInput {
  place: DayPlace;
  /** data/<place>/manifest.json, null when the place has none. */
  manifest: ManifestLike | null;
  /** schemas/sources.json. */
  sources: SourcesFile;
  use?: Use;
}

/** A figure the story does not show, and why. */
export interface Absence { layer: string; key: string | null; why: Text }

export type DayResult =
  | { story: Story; optIns: OptIn[]; /** every `layer.key` the texts cite */ cites: string[]; absences: Absence[]; /** the licence gate's marks (tier B), one per source */ notices: Text[] }
  | { skip: string };

export const NO_DATA: Text = L('No data here', 'Fără date aici');
export const noData = (why: Text): Text => L(`${NO_DATA.en}: ${why.en}.`, `${NO_DATA.ro}: ${why.ro}.`);

/** The Romanian rule for "de" after a whole count (the rule of core/access-describe.ts, reused). */
export const needsDe = (v: number): boolean => Number.isInteger(v) && de(v);

/** A figure's name in words, for the absence sentence ("the share of buildings with a height"). */
export type Label = Text;

interface LayerVerdict { ok: true; credits: string[]; notice: Text | null }
interface LayerStop { ok: false; why: Text }

/** Reads the place's figures for one story: what may be cited, what is absent and why, which sources are credited. */
export class Reader {
  readonly absences: Absence[] = [];
  readonly cites = new Set<string>();
  private readonly reg: SourceRegistry;
  private readonly verdicts = new Map<string, LayerVerdict | LayerStop>();
  private readonly use: Use;
  readonly input: DayInput;

  constructor(input: DayInput) {
    this.input = input;
    this.reg = indexRegistry(input.sources);
    this.use = input.use ?? DAY_USE;
  }

  /** The licence side of a layer for this place: its registry sources through the gate, and the place's own credit. */
  layer(layer: string, label: Label): LayerVerdict | LayerStop {
    const had = this.verdicts.get(layer);
    if (had) return had;
    const p = this.input.place;
    const { ids } = tierOf(this.input.sources as unknown as SourcesLike, p.id, layer);
    let v: LayerVerdict | LayerStop;
    if (!ids.length) v = { ok: false, why: L(`the source of ${label.en} is not in the source registry for ${p.name.en}, so its license is not known`, `sursa pentru ${label.ro} nu e în registrul de surse pentru ${p.name.ro}, deci licența ei nu e cunoscută`) };
    else {
      const g = gate([{ what: layer, provenance: { sources: ids }, place: p.id }], this.use, this.reg);
      const credited = ids.filter((id) => !!p.credits?.[id]);
      if (!g.ok) v = { ok: false, why: L(`the license of the source of ${label.en} does not allow it in a published story`, `licența sursei pentru ${label.ro} nu o permite într-o poveste publicată`) };
      else if (!credited.length) v = { ok: false, why: L(`${p.name.en} does not credit a source for ${label.en}`, `${p.name.ro} nu creditează o sursă pentru ${label.ro}`) };
      else v = { ok: true, credits: credited, notice: g.notice ? L(g.notice.en, g.notice.ro) : null };
    }
    this.verdicts.set(layer, v);
    return v;
  }

  /** The raw value of the manifest (`count` is the layer's own count), for the template's decisions only: it never
   *  reaches a text. undefined when the place does not have it. */
  value(layer: string, key: string): unknown {
    const e = this.input.manifest?.[layer];
    if (!e) return undefined;
    return key === 'count' ? e.count ?? undefined : e.stats?.[key];
  }

  /** `{layer.key}` when the place has the number and its source may be shown; null, with the absence recorded, otherwise.
   *  `positive`: a zero is an absence too (nothing mapped is not "0 of them"). */
  cite(layer: string, key: string, label: Label, opts: { positive?: boolean } = {}): string | null {
    const p = this.input.place;
    const miss = (why: Text): null => { if (!this.absences.some((a) => a.layer === layer && a.key === key)) this.absences.push({ layer, key, why }); return null; };
    if (!this.input.manifest) return miss(L(`${p.name.en} has no data manifest yet`, `${p.name.ro} nu are încă un manifest de date`));
    if (!this.input.manifest[layer]) return miss(L(`${label.en} is not in the data of ${p.name.en}`, `${label.ro} nu e în datele pentru ${p.name.ro}`));
    const v = this.value(layer, key);
    if (typeof v !== 'number' || !Number.isFinite(v)) return miss(L(`${label.en} is not recorded for ${p.name.en}`, `${label.ro} nu e înregistrat pentru ${p.name.ro}`));
    if (opts.positive && !(v > 0)) return miss(L(`${label.en} has nothing recorded in ${p.name.en}`, `${label.ro} nu are nimic înregistrat în ${p.name.ro}`));
    const lic = this.layer(layer, label);
    if (!lic.ok) return miss(lic.why);
    this.cites.add(`${layer}.${key}`);
    return `{${layer}.${key}}`;
  }

  /** Why a figure was not cited (the absence recorded by `cite`). */
  why(layer: string, key: string): Text {
    return this.absences.find((a) => a.layer === layer && a.key === key)?.why ?? L('the figure is missing', 'cifra lipsește');
  }

  /** A text that needs every one of its figures: the template's sentence when all are there, else "No data here: ..."
   *  with the reason of the first missing one. */
  line(needs: [layer: string, key: string, label: Label, opts?: { positive?: boolean }][], say: (...tokens: string[]) => Text): { text: Text; short: Text | null; ok: boolean } {
    const tokens = needs.map(([l, k, label, o]) => this.cite(l, k, label, o));
    const gone = needs.find((_, i) => tokens[i] === null);
    return gone ? { text: noData(this.why(gone[0], gone[1])), short: noData(gone[2]), ok: false } : { text: say(...(tokens as string[])), short: null, ok: true };
  }

  /** Romanian counts: "{layer.key} de" from 20 up, except when the last two digits are 01 to 19 ("19 linii", "20 de
   *  linii", "101 linii", "120 de linii"). Decided on the manifest's value; the text still carries only the key. */
  de(token: string): string {
    const m = /^\{([\w-]+)\.([\w-]+)\}$/.exec(token), v = m ? this.value(m[1], m[2]) : undefined;
    return typeof v === 'number' && needsDe(v) ? `${token} de` : token;
  }

  /** The credit keys of the place for the layers cited so far (what the screen credits), sorted. */
  credits(layers?: string[]): string[] {
    const from = layers ?? [...new Set([...this.cites].map((c) => c.split('.')[0]))];
    const out = new Set<string>();
    for (const l of from) { const v = this.verdicts.get(l); if (v?.ok) for (const c of v.credits) out.add(c); }
    return [...out].sort();
  }

  notices(): Text[] {
    const out: Text[] = [];
    for (const v of this.verdicts.values()) if (v.ok && v.notice && !out.some((n) => n.en === v.notice!.en)) out.push(v.notice);
    return out;
  }
}

/** Why a place cannot take a day template at all: no usable place.json, or a module the story draws with is missing. */
export function dayProblem(p: DayPlace, modules: string[]): string | null {
  const bad = placeProblem(p);
  if (bad) return bad;
  const missing = modules.filter((m) => !(p.modules ?? []).includes(m));
  return missing.length ? `${p.id} does not have the module ${missing.join(', ')}: the story would have nothing to draw` : null;
}

/** The layers a story's texts cite (`{layer.key}`), for the checks. */
export function tokensOf(story: Story): string[] {
  const out = new Set<string>();
  for (const m of JSON.stringify(story).matchAll(/\{([\w-]+\.[\w-]+)\}/g)) out.add(m[1]);
  return [...out].sort();
}
