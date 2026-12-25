// The one licence gate: gate(items, use, registry) -> allowed, allowed with the visible mark, or stopped with every
// reason at once. One table decides (matrix.ts); nothing else in this folder compares tiers.
import type { Lang } from '../types';
import { cell } from './matrix';
import { resolve, type SourceRegistry } from './registry';
import type { GateItem, GateVerdict, ResolvedSource, Use } from './types';

/** The visible mark next to a source (the same words as core/profile.ts creditNotice for B and D). */
export function noticeOf(s: Pick<ResolvedSource, 'tier' | 'text'>, lang: Lang): string | null {
  const ro = lang === 'ro';
  if (s.tier === 'B') return ro ? `Date pentru uz necomercial, sursa ${s.text}` : `Non-commercial data, source ${s.text}`;
  if (s.tier === 'D') return ro ? `Licența încă neconfirmată, sursa ${s.text}` : `License not confirmed yet, source ${s.text}`;
  if (s.tier === 'U') return ro ? `Datele tale, neverificate, sursa ${s.text}` : `Your own data, not verified, source ${s.text}`;
  return null;
}

const TIER_WORD: Record<string, string> = { B: 'non-commercial', D: 'license not confirmed', U: 'user data, not verified', C: 'a proprietary service', A: 'open' };

export function gate(items: GateItem[], use: Use, reg: SourceRegistry): GateVerdict {
  const reasons: string[] = [];
  const en: string[] = [];
  const ro: string[] = [];
  for (const it of items) {
    for (const id of it.provenance.sources) {
      const s = resolve(reg, id, it.place);
      if (!s) {
        // Unknown: counts as D (null over wrong), with no mark on the public view (as core/profile.ts sourceNotice).
        if (use !== 'view-public') reasons.push(`${it.what}: source "${id}" is not in the registry (counts as D)`);
        continue;
      }
      if (s.private && use !== 'view-public') { reasons.push(`${it.what}: source "${id}" is private (not for publication)`); continue; }
      const c = cell(s.tier, use);
      if (c === 'block') { reasons.push(`${it.what}: source "${id}" is tier ${s.tier} (${TIER_WORD[s.tier]}), not allowed for ${use}`); continue; }
      if (c === 'notice') {
        const e = noticeOf(s, 'en'); const r = noticeOf(s, 'ro');
        if (e && !en.includes(e)) en.push(e);
        if (r && !ro.includes(r)) ro.push(r);
      }
    }
  }
  if (reasons.length) return { ok: false, reasons };
  return en.length ? { ok: true, notice: { en: en.join('; '), ro: ro.join('; ') } } : { ok: true, notice: null };
}
