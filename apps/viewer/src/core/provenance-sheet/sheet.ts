import { CERTAINTY_TEXT, type Certainty as CertaintyStep } from '../certainty';
import { creditNotice, licenseGate as sourceGate } from '../profile';
import { licenseGate, outputProfileOf } from '@orizont3d/core/licence/output-gate';
import type { Credit } from '../types';
import type { Certainty, LayerRecord, Provenance } from '@orizont3d/core/layers/types';
import { licenceLabel, readLicence } from './licence';
import type { SheetLang, SheetProfile, SheetRow, SheetWarning, SourceSheet, Tier } from './types';

/** The tiers a commercial build may use (the same rule as core/profile.ts COMMERCIAL; tested against sourceInProfile). */
export const COMMERCIAL_TIERS: Tier[] = ['A', 'C'];

/** The layer's certainty on the 4 existing steps (core/certainty.ts); `unknown` / null = not stated. */
export const CERTAINTY_STEP: Record<Certainty, CertaintyStep | null> = { measured: 'near', modeled: 'likely', estimated: 'foreseeable', unknown: null };

const T = {
  en: { source: 'Source', sources: 'Sources', more: (n: number) => `+${n} more`, notConfirmed: 'License not confirmed', unnamed: 'Source not named', nc: 'non-commercial', d: 'license not confirmed yet' },
  ro: { source: 'Sursă', sources: 'Surse', more: (n: number) => `+${n} altele`, notConfirmed: 'Licența neconfirmată', unnamed: 'Sursa fără nume', nc: 'necomercial', d: 'licența încă neconfirmată' },
};

/** A place.json credit as a layer's provenance (the text, license, tier, url as the place wrote them; year and certainty are
 *  not in a credit, so they stay null: never guessed). */
export function provenanceFromCredit(c: Credit, extra: { year?: number | null; certainty?: Certainty | null } = {}): Provenance {
  return { text: c.text || null, licence: c.license || null, tier: c.tier ?? null, year: extra.year ?? null, certainty: extra.certainty ?? null, url: c.url };
}

export interface SheetOptions {
  profile?: SheetProfile;
  lang?: SheetLang;
  /** The credit line stops at this many characters: the last sources become "+N more" (the marks stay). */
  maxCreditChars?: number;
}

const effective = (t: Tier | null): Tier => t ?? 'D';
const mark = (t: Tier, lang: SheetLang): string | null => (t === 'B' ? T[lang].nc : t === 'D' ? T[lang].d : null);

function studioV0CommercialOk(p: Provenance): boolean {
  if (!p.text?.trim()) return false;
  if (!p.licence?.trim() || /^not declared|unknown|^\?$/i.test(p.licence.trim())) return false;
  // since studio-v0 asks the one license gate (core/profile.ts), D is stopped on a commercial page there too
  return p.tier !== null && p.tier !== 'B' && p.tier !== 'D';
}

function toRow(group: LayerRecord[], lang: SheetLang): SheetRow {
  const p = group[0].provenance;
  const tier = p.tier;
  const eff = effective(tier);
  const licence = readLicence(p.licence);
  const label = licenceLabel(licence);
  const step = p.certainty ? CERTAINTY_STEP[p.certainty] : null;
  const named = p.text?.trim() || null;
  const attribution = named ? `${named} (${label ?? T[lang].notConfirmed})` : T[lang].unnamed;
  // the one gate reads the tier AND the license: a non-commercial license next to tier A or C restricts like tier B
  const src = { tier: eff, license: p.licence, nonCommercial: licence.nonCommercial };
  const nonCommercial = sourceGate(src, 'public').nonCommercial;
  const notice = named ? creditNotice({ text: named, license: p.licence ?? '', tier: nonCommercial && eff !== 'D' ? 'B' : eff }, lang) : null;
  return {
    layerIds: group.map((l) => l.id), layerNames: group.map((l) => l.name),
    source: named, url: p.url ?? null, tier, effectiveTier: eff, licence, year: p.year, certainty: step,
    certaintyLabel: step ? CERTAINTY_TEXT[lang][step][0] : null,
    attribution, notice, nonCommercial,
    commercialOk: sourceGate(src, 'commercial').allowed, publicOk: sourceGate(src, 'public').allowed, studioV0CommercialOk: studioV0CommercialOk(p),
    visible: group.some((l) => l.visible),
  };
}

function warningsFor(row: SheetRow, profile: SheetProfile, lang: SheetLang): SheetWarning[] {
  const out: SheetWarning[] = [];
  const w = (code: SheetWarning['code'], severity: SheetWarning['severity'], message: string) => out.push({ code, severity, layerIds: row.layerIds, sourceText: row.source, message });
  const who = row.source ?? row.layerNames.join(', ');
  const ro = lang === 'ro';
  if (!row.source) w('attribution-missing', 'block', ro ? `${who}: sursa nu are nume, nu se poate atribui` : `${who}: the source is not named, so it cannot be credited`);
  // The one license gate (core/licence/output-gate.ts) withholds tier D from every public output: on a page it
  // blocks, the public profile included.
  const held = licenseGate([{ id: who, text: who, license: row.licence.written || '-', tier: row.effectiveTier }], outputProfileOf(profile), 'print').withheld[0];
  const dSeverity: SheetWarning['severity'] = held?.code === 'unconfirmed' ? 'block' : 'warn';
  if (row.tier === null) w('tier-unconfirmed', dSeverity, ro ? `${who}: fără nivel (A-D); se numără ca D` : `${who}: no tier (A-D); counts as D`);
  else if (row.effectiveTier === 'D') w('tier-unconfirmed', dSeverity, ro ? `${who}: licența încă neconfirmată (D)` : `${who}: license not confirmed yet (D)`);
  if (row.nonCommercial && row.effectiveTier !== 'D' && profile === 'public') w('noncommercial-notice', 'warn', ro ? `${who}: date necomerciale (B), marcaj vizibil obligatoriu` : `${who}: non-commercial data (B), a visible notice is required`);
  if (profile === 'commercial' && !row.commercialOk) w('tier-not-commercial', 'block', row.nonCommercial && row.effectiveTier !== 'B' && row.effectiveTier !== 'D'
    ? (ro ? `${who}: licența e necomercială, nu intră în profilul comercial (nivelul ${row.effectiveTier} nu o schimbă)` : `${who}: the license is non-commercial, so it is not allowed in the commercial profile (tier ${row.effectiveTier} does not change that)`)
    : (ro ? `${who}: nivelul ${row.effectiveTier} nu intră în profilul comercial (doar A și C)` : `${who}: tier ${row.effectiveTier} is not allowed in the commercial profile (A and C only)`));
  if (profile === 'commercial' && !row.commercialOk && row.studioV0CommercialOk) w('studio-v0-differs', 'info', ro ? `${who}: profile.ts îl oprește în comercial, studio-v0 (licenses.ts) îl lasă să treacă; decizia e deschisă` : `${who}: profile.ts stops it in commercial, studio-v0 (licenses.ts) lets it through; the decision is open`);
  if (row.licence.kind === 'none') w('licence-missing', 'warn', ro ? `${who}: ${T.ro.notConfirmed}` : `${who}: ${T.en.notConfirmed}`);
  else if (row.licence.kind === 'free-text') w('licence-unrecognized', 'warn', ro ? `${who}: licența "${row.licence.written}" nu e un id SPDX cunoscut` : `${who}: the license "${row.licence.written}" is not a known SPDX id`);
  if (row.year === null) w('year-missing', 'info', ro ? `${who}: anul lipsește` : `${who}: the year is missing`);
  if (row.certainty === null) w('certainty-missing', 'info', ro ? `${who}: certitudinea nu e declarată` : `${who}: the certainty is not stated`);
  return out;
}

/** The one line for a map / clip / export: "Source: A; B (non-commercial)" for the visible layers, each source once. */
export function buildCreditLine(rows: SheetRow[], lang: SheetLang, maxChars?: number): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const r of rows) {
    if (!r.visible || !r.source || seen.has(r.source)) continue;
    seen.add(r.source);
    const m = mark(r.effectiveTier, lang);
    parts.push(m ? `${r.source} (${m})` : r.source);
  }
  if (!parts.length) return '';
  const line = (list: string[], extra = 0) => `${list.length + extra > 1 ? T[lang].sources : T[lang].source}: ${list.join('; ')}${extra ? `; ${T[lang].more(extra)}` : ''}`;
  if (!maxChars || line(parts).length <= maxChars) return line(parts);
  for (let keep = parts.length - 1; keep >= 1; keep--) { const l = line(parts.slice(0, keep), parts.length - keep); if (l.length <= maxChars) return l; }
  return line(parts.slice(0, 1), parts.length - 1);
}

export function buildSourceSheet(layers: LayerRecord[], opts: SheetOptions = {}): SourceSheet {
  const profile = opts.profile ?? 'public';
  const lang = opts.lang ?? 'en';
  const skipped: SourceSheet['skipped'] = [];
  const groups = new Map<string, LayerRecord[]>();
  for (const l of layers) {
    if (l.kind === 'annotation') { skipped.push({ id: l.id, name: l.name, reason: lang === 'ro' ? 'desenele autorului, fără sursă externă' : "the author's own drawings, no outside source" }); continue; }
    const p = l.provenance;
    const key = JSON.stringify([p.text?.trim() ?? null, p.licence ?? null, p.tier, p.year, p.certainty, p.url ?? null, p.text ? '' : l.id]);
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(l);
  }
  const rows = [...groups.values()].map((g) => toRow(g, lang));
  const warnings = rows.flatMap((r) => warningsFor(r, profile, lang));
  const fullList = [...new Set(rows.map((r) => (r.year ? `${r.attribution}, ${r.year}` : r.attribution)))];
  return { profile, lang, rows, creditLine: buildCreditLine(rows, lang, opts.maxCreditChars), fullList, warnings, blocked: warnings.some((x) => x.severity === 'block'), skipped };
}
