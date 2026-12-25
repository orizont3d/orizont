// buildMark / guardExport: the one decision every export point asks. It READS the source sheet and the gate of
// core/profile.ts (the app's one license gate, licenseGate): the commercial profile stops B, D, an unconfirmed (no
// tier) source and a non-commercial license whatever its tier; the public profile lets them through with the mark
// (tier D by the gate's provisional switch D_ON_PUBLIC). A visible mark is never optional: the line, the stamp and the
// notices go into the file.
import { PROFILE, type Profile } from '../profile';
import { buildSourceSheet, type SheetLang, type SheetRow } from '../provenance-sheet';
import { toRecords } from './sources';
import type { Blocked, ExportKind, ExportMark, MarkFlag, MarkInput, MarkOptions } from './types';

const T = {
  en: {
    none: 'Sources: not stated',
    nc: 'Non-commercial data', unconfirmed: 'License not confirmed',
    noLicence: (s: string) => `License not confirmed, source ${s}`,
    noName: 'A source is not named, so it cannot be credited',
    blockedTier: (names: string, kinds: string) => `This export is blocked in the commercial profile: ${names} ${names.includes(';') ? 'rest' : 'rests'} on ${kinds} data. Remove ${names.includes(';') ? 'those layers' : 'that layer'} or use the public version.`,
    kindNc: 'non-commercial (B)', kindD: 'not yet confirmed (D)', kindBoth: 'non-commercial (B) or not yet confirmed (D)',
    blockedNone: 'This export is blocked in the commercial profile: no source is named for the data in it. Name the source, then export again.',
    blockedPublic: (names: string) => `This export is blocked: the license of ${names} is not confirmed yet (D). Confirm the license, or remove ${names.includes(';') ? 'those layers' : 'that layer'}.`,
  },
  ro: {
    none: 'Surse: nespecificate',
    nc: 'Date necomerciale', unconfirmed: 'Licența neconfirmată',
    noLicence: (s: string) => `Licența neconfirmată, sursa ${s}`,
    noName: 'O sursă nu are nume, deci nu poate fi atribuită',
    blockedTier: (names: string, kinds: string) => `Exportul e blocat în profilul comercial: ${names} se bazează pe date ${kinds}. Scoate ${names.includes(';') ? 'straturile' : 'stratul'} sau folosește versiunea publică.`,
    kindNc: 'necomerciale (B)', kindD: 'încă neconfirmate (D)', kindBoth: 'necomerciale (B) sau încă neconfirmate (D)',
    blockedNone: 'Exportul e blocat în profilul comercial: datele din el nu au nicio sursă numită. Numește sursa și exportă din nou.',
    blockedPublic: (names: string) => `Exportul e blocat: licența pentru ${names} nu e încă confirmată (D). Confirmă licența sau scoate ${names.includes(';') ? 'straturile' : 'stratul'}.`,
  },
} as const;

const name = (r: SheetRow, lang: SheetLang) => r.source ?? (r.layerNames.join(', ') || (lang === 'ro' ? 'sursa fără nume' : 'unnamed source'));

function blockOf(rows: SheetRow[], profile: Profile, lang: SheetLang): Blocked | null {
  const t = T[lang];
  // the public profile: only what the one license gate refuses there (tier D, when `D_ON_PUBLIC` says 'blocked')
  if (profile !== 'commercial') {
    const stopped = rows.filter((r) => !r.publicOk);
    if (!stopped.length) return null;
    const names = [...new Set(stopped.map((r) => name(r, lang)))];
    return { code: 'tier-not-commercial', sources: names, message: t.blockedPublic(names.join('; ')) };
  }
  if (!rows.length) return { code: 'no-source', sources: [], message: t.blockedNone };
  const bad = rows.filter((r) => !r.commercialOk);
  if (bad.length) {
    const hasD = bad.some((r) => r.effectiveTier === 'D'), hasB = bad.some((r) => r.effectiveTier !== 'D' && r.nonCommercial);
    const names = [...new Set(bad.map((r) => name(r, lang)))].join('; ');
    return { code: 'tier-not-commercial', sources: [...new Set(bad.map((r) => name(r, lang)))], message: t.blockedTier(names, hasB && hasD ? t.kindBoth : hasB ? t.kindNc : t.kindD) };
  }
  if (rows.some((r) => !r.source)) return { code: 'no-source', sources: [], message: t.blockedNone };
  return null;
}

/** The mark of an export: pure, the same for every format. `input` = the sources of what leaves (visible layers only count). */
export function buildMark(input: MarkInput, opts: MarkOptions = {}): ExportMark {
  const profile = opts.profile ?? PROFILE, lang = opts.lang ?? 'en', t = T[lang];
  const sheet = buildSourceSheet(toRecords(input), { profile, lang, maxCreditChars: opts.maxCreditChars });
  const rows = sheet.rows.filter((r) => r.visible);
  const nc = rows.some((r) => r.nonCommercial);
  const unconfirmed = !rows.length || rows.some((r) => r.effectiveTier === 'D' || r.licence.kind === 'none' || !r.source);
  const flag: MarkFlag = nc && unconfirmed ? 'both' : nc ? 'non-commercial' : unconfirmed ? 'not-confirmed' : 'none';
  const stamp = flag === 'none' ? null : flag === 'both' ? `${t.nc}; ${t.unconfirmed.toLowerCase()}` : flag === 'non-commercial' ? t.nc : t.unconfirmed;
  const notices: string[] = [];
  for (const r of rows) {
    if (r.notice) notices.push(r.notice);
    else if (r.source && r.licence.kind === 'none') notices.push(t.noLicence(r.source));
    if (!r.source) notices.push(t.noName);
  }
  const creditLine = sheet.creditLine || t.none;
  const lines = [creditLine, ...(stamp ? [stamp] : []), ...[...new Set(notices)]];
  return { profile, lang, blocked: blockOf(rows, profile, lang), creditLine, notices: [...new Set(notices)], flag, stamp, lines, fullList: sheet.fullList, sheet };
}

export type Guard = { ok: true; mark: ExportMark } | { ok: false; mark: ExportMark; message: string };

/** Ask before making the file: `ok` with the mark to apply, or `ok: false` with the message to show (role="alert"). `kind`
 *  is only for the caller's bookkeeping; every kind is judged by the same rule. */
export function guardExport(input: MarkInput, opts: MarkOptions & { kind?: ExportKind } = {}): Guard {
  const mark = buildMark(input, opts);
  return mark.blocked ? { ok: false, mark, message: mark.blocked.message } : { ok: true, mark };
}
