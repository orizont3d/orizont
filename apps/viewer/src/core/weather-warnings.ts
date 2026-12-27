// The warnings in force (ANM, CAP / GeoJSON, level A). Pure. A warning is an official statement about a forecast,
// not a measurement; the colour code (yellow, orange, red) is ANM's and is always printed as a word beside the
// colour and as a different line pattern, so it never relies on hue.
import type { Lang } from '@orizont3d/viewer/core/types';

export interface WarningProps {
  id: string; feed: string; area_code: string; area_name: string; level: number | null; level_name: string | null; level_en: string | null;
  type_name: string | null; issued: string | null; onset: string | null; expires: string | null; phenomena: string | null; message_text?: string | null; covers_place: boolean;
}

export const LEVELS: Record<number, { en: string; ro: string; color: string; dash: number[] }> = {
  1: { en: 'yellow', ro: 'galben', color: '#d9a400', dash: [] },
  2: { en: 'orange', ro: 'portocaliu', color: '#e0701f', dash: [4, 2] },
  3: { en: 'red', ro: 'roșu', color: '#c2271f', dash: [1, 2] },
};

const t = (s: string | null | undefined) => { const v = s ? Date.parse(s) : NaN; return Number.isFinite(v) ? v : null; };

/** The features of the warnings file as properties (a feature without a usable level keeps `level: null`). */
export function parseWarnings(fc: unknown): WarningProps[] {
  const feats = (fc as { features?: { properties?: Partial<WarningProps> }[] } | null)?.features;
  if (!Array.isArray(feats)) return [];
  return feats.map((f) => f.properties ?? {}).map((p) => ({
    id: String(p.id ?? ''), feed: String(p.feed ?? ''), area_code: String(p.area_code ?? ''), area_name: String(p.area_name ?? p.area_code ?? ''),
    level: typeof p.level === 'number' && p.level in LEVELS ? p.level : null, level_name: p.level_name ?? null, level_en: p.level_en ?? null,
    type_name: p.type_name ?? null, issued: p.issued ?? null, onset: p.onset ?? null, expires: p.expires ?? null, phenomena: p.phenomena ?? null,
    message_text: p.message_text ?? null, covers_place: !!p.covers_place,
  }));
}

/** In force at `nowMs`: not expired, and (when it has an onset) begun. A warning with no expiry is taken as in force (the file says so). */
export function inForce(w: Pick<WarningProps, 'onset' | 'expires'>, nowMs: number): boolean {
  const on = t(w.onset), ex = t(w.expires);
  return (on === null || on <= nowMs) && (ex === null || ex > nowMs);
}

/** The state of the place at a moment: how many warnings hold its centre, the highest level, and the county's others. */
export function placeState(ws: WarningProps[], nowMs: number): { here: WarningProps[]; county: WarningProps[]; maxLevel: number } {
  const live = ws.filter((w) => inForce(w, nowMs));
  const here = live.filter((w) => w.covers_place && w.level !== null);   // B14: level 0 / unknown does not count as covering the city
  return { here, county: live.filter((w) => !here.includes(w)), maxLevel: Math.max(0, ...here.map((w) => w.level ?? 0)) };
}

export const levelWord = (level: number | null, lang: Lang): string => (level !== null && LEVELS[level] ? LEVELS[level][lang] : lang === 'ro' ? 'nivel necunoscut' : 'unknown level');

/** One line: "Orange warning, Cluj area: heavy rain." Times in the place's zone (the file's own offset is kept: the time is read as written). */
export function warningLine(w: WarningProps, lang: Lang): string {
  const ex = w.expires ? `${w.expires.slice(8, 10)}.${w.expires.slice(5, 7)} ${w.expires.slice(11, 16)}` : null;
  const what = (w.phenomena ?? '').replace(/;\s*$/, '').trim();
  const head = lang === 'ro' ? `Avertizare ${levelWord(w.level, lang)}, ${w.area_name}` : `${levelWord(w.level, lang)[0].toUpperCase()}${levelWord(w.level, lang).slice(1)} warning, ${w.area_name}`;
  const until = ex ? (lang === 'ro' ? `, până la ${ex}` : `, until ${ex}`) : '';
  return `${head}${what ? `: ${what}` : ''}${until}.`;
}

/** The sentence for the moment: nothing in force is a real answer and is said so. */
export function stateSentence(ws: WarningProps[], nowMs: number, lang: Lang, placeName: string): string {
  const { here, county, maxLevel } = placeState(ws, nowMs);
  if (!here.length && !county.length) return lang === 'ro' ? `Nicio avertizare ANM în vigoare pentru ${placeName} sau județ.` : `No ANM warning in force for ${placeName} or its county.`;
  if (!here.length) return lang === 'ro' ? `Nicio avertizare ANM nu acoperă centrul orașului ${placeName}; în județ: ${county.length} zone.` : `No ANM warning covers the centre of ${placeName}; in the county: ${county.length} area${county.length === 1 ? '' : 's'}.`;
  return lang === 'ro' ? `${here.length} avertizări ANM acoperă ${placeName}; cea mai ridicată: ${levelWord(maxLevel || null, lang)}.` : `${here.length} ANM warning${here.length === 1 ? '' : 's'} cover${here.length === 1 ? 's' : ''} ${placeName}; the highest: ${levelWord(maxLevel || null, lang)}.`;
}
