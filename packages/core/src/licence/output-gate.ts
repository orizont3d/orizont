// THE license gate for everything that leaves the app (C10b): one function, `licenseGate(sources, profile, path)`,
// asked by every output path and by the layer panel. It answers, per source, allowed (with its exact credit and, for B
// / U, the visible mark) or withheld (with the reason in English and Romanian, so the caller shows it: nothing is
// dropped in silence).
//
// The rule: A open.................... allowed everywhere; the export carries the attribution.
//                               withheld on every paid / commercial output (a non-commercial license on any tier, or an
import type { Lang } from '../lang';

export type OutputProfile = 'public-free' | 'public-commercial' | 'private';
export const OUTPUT_PROFILES: OutputProfile[] = ['public-free', 'public-commercial', 'private'];

/** Where the thing goes. `view` is the layer panel of the public map (what a visitor can switch on). */
export type OutputPath = 'view' | 'image' | 'video' | 'data' | 'qgis' | 'share-link' | 'embed' | 'studio-page' | 'print' | 'public-build' | 'public-repo';
export const OUTPUT_PATHS: OutputPath[] = ['view', 'image', 'video', 'data', 'qgis', 'share-link', 'embed', 'studio-page', 'print', 'public-build', 'public-repo'];

export type OutputTier = 'A' | 'B' | 'C' | 'D' | 'U';

/** DECIDED: tier D is blocked on the public profiles too. 'notice' stays a value only for tests and for a future
 *  reversal; core/profile.ts re-exports it. */
export const D_ON_PUBLIC: 'notice' | 'blocked' = 'blocked';

/** One source as the gate reads it: a place credit, a registry entry, a layer's manifest line. */
export interface OutputSource {
  /** The credit key or registry id (what the reason names when there is no text). */
  id: string;
  /** The exact attribution, as the registry / the place writes it. */
  text?: string | null;
  license?: string | null;
  tier?: string | null;
  url?: string | null;
  /** Made from at least one non-commercial input (its own tier may be A or C). */
  nonCommercial?: boolean;
  /** The place marks the source private (not for publication). */
  private?: boolean;
}

export type WithheldCode = 'unconfirmed' | 'non-commercial' | 'private' | 'not-in-repo' | 'no-source' | 'no-license';

export interface AllowedSource {
  source: OutputSource;
  tier: OutputTier;
  /** The credit line the output carries: "<text> (<license>)" plus the link when there is one. */
  credit: string;
  /** The visible mark (B non-commercial, U your data), or null. */
  notice: Record<Lang, string> | null;
}
export interface WithheldSource { source: OutputSource; tier: OutputTier; code: WithheldCode; reason: Record<Lang, string> }

export interface OutputGateResult {
  profile: OutputProfile;
  path: OutputPath;
  /** Nothing withheld. */
  ok: boolean;
  allowed: AllowedSource[];
  withheld: WithheldSource[];
  /** The credit lines of the allowed sources, each once, in order: what the output must carry. */
  credits: string[];
  /** The marks of the allowed sources, each once, per language. */
  notices: Record<Lang, string[]>;
}

const TIERS: OutputTier[] = ['A', 'B', 'C', 'D', 'U'];
const tierOf = (t: string | null | undefined): OutputTier => (TIERS.includes(t as OutputTier) ? (t as OutputTier) : 'D');

/** A license text that forbids commercial use (CC BY-NC..., "non-commercial", "necomercial"). */
export const isNonCommercialLicense = (license: string | null | undefined): boolean => !!license && /(^|[^a-z])nc([^a-z]|$)|non[- ]?commercial|necomercial/i.test(license);

const PATH_WORD: Record<OutputPath, Record<Lang, string>> = {
  view: { en: 'the public map', ro: 'pe harta publică' },
  image: { en: 'the image', ro: 'în imagine' },
  video: { en: 'the clip', ro: 'în clip' },
  data: { en: 'the data export', ro: 'în exportul de date' },
  qgis: { en: 'the QGIS project', ro: 'în proiectul QGIS' },
  'share-link': { en: 'the shared link', ro: 'în linkul distribuit' },
  embed: { en: 'the embed code', ro: 'în codul de încorporare' },
  'studio-page': { en: 'the published page', ro: 'în pagina publicată' },
  print: { en: 'the printed report', ro: 'în raportul tipărit' },
  'public-build': { en: 'the public site', ro: 'pe site-ul public' },
  'public-repo': { en: 'the public repository', ro: 'în depozitul public' },
};

/** The output's name in a sentence: EN "the clip", RO with its preposition ("în clip", "pe harta publică"). */
export const pathWord = (path: OutputPath, lang: Lang): string => PATH_WORD[path][lang];

const nameOf = (s: OutputSource): string => (s.text?.trim() || s.id);

function reasonOf(code: WithheldCode, s: OutputSource, path: OutputPath): Record<Lang, string> {
  const n = nameOf(s), en = PATH_WORD[path].en, ro = PATH_WORD[path].ro;
  switch (code) {
    case 'unconfirmed': return {
      en: `${n}: left out of ${en}, its license is not confirmed yet (level D).`,
      ro: `${n} nu intră ${ro}: licența sursei nu e confirmată încă (nivel D).`,
    };
    case 'non-commercial': return {
      en: `${n}: left out of ${en}, the source allows non-commercial use only (level B) and this output is commercial.`,
      ro: `${n} nu intră ${ro}: sursa permite doar uz necomercial (nivel B), iar acest rezultat e comercial.`,
    };
    case 'private': return {
      en: `${n}: left out of ${en}, the source is private (not for publication).`,
      ro: `${n} nu intră ${ro}: sursa e privată (nu se publică).`,
    };
    case 'not-in-repo': return {
      en: `${n}: left out of ${en}, ${s.tier === 'U' ? 'data a person brought' : 'a proprietary service\'s data'} is never copied into the public repository.`,
      ro: `${n} nu intră ${ro}: ${s.tier === 'U' ? 'datele aduse de o persoană' : 'datele unui serviciu proprietar'} nu se copiază niciodată în depozitul public.`,
    };
    case 'no-source': return {
      en: `${n}: left out of ${en}, the source is not named.`,
      ro: `${n} nu intră ${ro}: sursa nu e numită.`,
    };
    case 'no-license': return {
      en: `${n}: left out of ${en}, no license is stated.`,
      ro: `${n} nu intră ${ro}: nu e declarată nicio licență.`,
    };
  }
}

/** The visible mark next to an allowed source (the words of core/profile.ts creditNotice, US spelling). */
export function markOf(tier: OutputTier, nonCommercial: boolean, text: string): Record<Lang, string> | null {
  if (tier === 'D') return { en: `License not confirmed yet, source ${text}`, ro: `Licența încă neconfirmată, sursa ${text}` };
  if (tier === 'U') return { en: `Your own data, not verified, source ${text}`, ro: `Datele tale, neverificate, sursa ${text}` };
  if (tier === 'B' || nonCommercial) return { en: `Non-commercial data, source ${text}`, ro: `Date pentru uz necomercial, sursa ${text}` };
  return null;
}

/** The credit line an output carries for one source. */
export function creditLine(s: OutputSource): string {
  const t = nameOf(s), l = s.license?.trim();
  return `${t}${l && !t.includes(l) ? ` (${l})` : ''}${s.url ? `, ${s.url}` : ''}`;
}

/** The one decision for one source. */
export function decide(s: OutputSource, profile: OutputProfile, path: OutputPath): WithheldCode | null {
  const tier = tierOf(s.tier);
  if (profile === 'private') return null;
  if (s.private) return 'private';
  if (path !== 'view') {
    if (!s.text?.trim()) return 'no-source';
    if (!s.license?.trim()) return 'no-license';
  }
  if (tier === 'D' && D_ON_PUBLIC === 'blocked') return 'unconfirmed';
  const nc = tier === 'B' || !!s.nonCommercial || isNonCommercialLicense(s.license);
  if (profile === 'public-commercial') {
    if (tier === 'D') return 'unconfirmed';
    if (nc) return 'non-commercial';
  }
  if (path === 'public-repo' && (tier === 'C' || tier === 'U')) return 'not-in-repo';
  if (path === 'public-repo' && nc) return 'non-commercial';
  return null;
}

/** THE gate: every source of one output, at once. */
export function licenseGate(sources: OutputSource[], profile: OutputProfile, path: OutputPath = 'data'): OutputGateResult {
  const allowed: AllowedSource[] = [], withheld: WithheldSource[] = [];
  const seen = new Set<string>();
  for (const s of sources) {
    const key = `${s.id}\u0000${s.text ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tier = tierOf(s.tier);
    const code = decide(s, profile, path);
    if (code) { withheld.push({ source: s, tier, code, reason: reasonOf(code, s, path) }); continue; }
    const nc = tier === 'B' || !!s.nonCommercial || isNonCommercialLicense(s.license);
    allowed.push({ source: s, tier, credit: creditLine(s), notice: markOf(tier, nc, nameOf(s)) });
  }
  const uniq = (xs: string[]) => [...new Set(xs)];
  return {
    profile, path, ok: withheld.length === 0, allowed, withheld,
    credits: uniq(allowed.map((a) => a.credit)),
    notices: { en: uniq(allowed.flatMap((a) => (a.notice ? [a.notice.en] : []))), ro: uniq(allowed.flatMap((a) => (a.notice ? [a.notice.ro] : []))) },
  };
}

/** The app's two build profiles (core/profile.ts) and a project's use, as gate profiles. */
export function outputProfileOf(p: 'public' | 'commercial' | 'private' | OutputProfile | null | undefined): OutputProfile {
  if (p === 'commercial' || p === 'public-commercial') return 'public-commercial';
  if (p === 'private') return 'private';
  return 'public-free';
}

/** The withheld reasons of a result in one language (what the UI and the build print). */
export const withheldLines = (r: Pick<OutputGateResult, 'withheld'>, lang: Lang): string[] => r.withheld.map((w) => w.reason[lang]);
