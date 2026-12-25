// Reads a licence as written in place.json / a layer ("CC BY 4.0", "ODbL 1.0", "public domain (NASA)") into an SPDX
// expression when it is one we are sure of. Anything else stays free text and is warned about: null over wrong.
import type { LicenceReading } from './types';

const CC_RE = /\bCC[ -]BY((?:[- ](?:NC|SA|ND))*)[ -](\d\.\d)\b/gi;
const SIMPLE: [RegExp, string][] = [
  [/\bCC0(?:[ -]1\.0)?\b/i, 'CC0-1.0'],
  [/\bODbL(?:[ -]?1\.0)?\b/i, 'ODbL-1.0'],
  [/\bODC-?By(?:[ -]1\.0)?\b/i, 'ODC-By-1.0'],
  [/\bCDLA[ -]Permissive[ -]2\.0\b/i, 'CDLA-Permissive-2.0'],
  [/\bMIT\b/, 'MIT'],
  [/\bApache[ -]2\.0\b/i, 'Apache-2.0'],
  [/\bOGL[ -]UK[ -]3\.0\b/i, 'OGL-UK-3.0'],
];

export function readLicence(written: string | null | undefined): LicenceReading {
  const w = written?.trim() || null;
  const none: LicenceReading = { kind: 'none', spdx: null, written: null, nonCommercial: false, shareAlike: false };
  if (!w || /^(-|\?|n\/a)$/i.test(w)) return none;
  if (/^(not declared|unknown|none)\b/i.test(w)) return { ...none, kind: 'free-text', written: w };
  const found: { at: number; id: string }[] = [];
  for (const m of w.matchAll(CC_RE)) {
    const mods = (m[1] ?? '').toUpperCase().match(/NC|SA|ND/g) ?? [];
    found.push({ at: m.index ?? 0, id: `CC-BY${mods.map((x) => `-${x}`).join('')}-${m[2]}` });
  }
  for (const [re, id] of SIMPLE) { const m = re.exec(w); if (m && !found.some((f) => f.id === id)) found.push({ at: m.index, id }); }
  if (found.length) {
    const ids = found.sort((a, b) => a.at - b.at).map((f) => f.id);
    const spdx = ids.join(' AND ');
    return { kind: 'spdx', spdx, written: w, nonCommercial: ids.some((i) => /-NC-/.test(i)), shareAlike: ids.some((i) => /-SA-/.test(i) || i === 'ODbL-1.0') };
  }
  if (/^public domain\b/i.test(w)) return { kind: 'public-domain', spdx: null, written: w, nonCommercial: false, shareAlike: false };
  if (/^own (data|work|model)|^the author's own/i.test(w)) return { kind: 'own', spdx: null, written: w, nonCommercial: false, shareAlike: false };
  return { kind: 'free-text', spdx: null, written: w, nonCommercial: /non-?commercial/i.test(w), shareAlike: false };
}

/** The licence as printed in a credit: the SPDX id when there is one, else the words as written. */
export const licenceLabel = (r: LicenceReading): string | null => r.spdx ?? r.written;
