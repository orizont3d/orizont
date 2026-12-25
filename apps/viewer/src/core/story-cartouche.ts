// The cartouche's data, shared by the Story's panel (ui/StoryCartouche.tsx, as DOM) and the clip's overlay
// (ui/clip-overlay/bistro.ts, as canvas): zone / subject / date / source, every value from the story (the date from
// the manifest's extraction day), never typed here. Pure.
import { extractedDate, sourceDate, sourceDateText, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from './types';

/** The one ornament the cartouche may carry: a basil leaf. */
export type CartoucheOrnament = 'basil';
export interface StoryCartoucheSpec { zone: Record<Lang, string>; subject: Record<Lang, string>; source: Record<Lang, string>; /** The manifest layer whose extraction day is the cartouche's date. */ dateOf: string; /** A stat of that layer that holds the day the DATA is from (YYYY-MM-DD, e.g. the OSM extract's own day); without it, the layer's extraction day. */ dateStat?: string; ornament?: CartoucheOrnament }
export type CartoucheKey = 'zone' | 'subject' | 'date' | 'source';

export const CARTOUCHE_LABELS: Record<Lang, Record<CartoucheKey, string>> = {
  ro: { zone: 'zona', subject: 'subiect', date: 'data', source: 'sursa' },
  en: { zone: 'zone', subject: 'subject', date: 'date', source: 'source' },
};

/** The cartouche's four rows, the date from the manifest (null while it is not read: the row then says nothing typed). */
export function cartoucheRows(spec: StoryCartoucheSpec, manifest: Manifest | null, lang: Lang): { key: CartoucheKey; value: string }[] {
  const stat = spec.dateStat ? (manifest?.[spec.dateOf]?.stats as Record<string, unknown> | undefined)?.[spec.dateStat] : undefined;
  const iso = spec.dateStat ? (typeof stat === 'string' ? stat : undefined) : undefined;
  const date = spec.dateStat ? (iso ? extractedDate(iso, lang) : null) : sourceDateText(sourceDate(manifest?.[spec.dateOf], lang), lang);
  return [{ key: 'zone' as const, value: spec.zone[lang] }, { key: 'subject' as const, value: spec.subject[lang] }, { key: 'date' as const, value: date ?? '-' }, { key: 'source' as const, value: spec.source[lang] }];
}
