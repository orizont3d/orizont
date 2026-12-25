// The start globe's numbers and words: how many map stories a place has, which ones the place card recommends, and
// the label of a place point. Every count is read from the stories the build ships (the public catalog), never
// written by hand. Pure.
import type { Story } from './stories';
import type { Lang } from './types';
import { formatNumber } from '../i18n';

/** The stories of a place that the Stories panel lists (a variant of another story is not a story of its own). */
export const placeStories = (all: readonly Story[], placeId: string): Story[] =>
  all.filter((s) => s.place === placeId && s.day > 0 && !(s as { variantOf?: string }).variantOf).sort((a, b) => a.day - b.day);

/** The stories the place card recommends: the first three, in the order of the Stories panel. */
export const recommendedStories = (all: readonly Story[], placeId: string, max = 3): Story[] => placeStories(all, placeId).slice(0, max);

/** "12 map stories" / "1 map story" / "12 povești pe hartă" / "o poveste pe hartă" (the count is a number, not a word). */
export function storyCountText(n: number, lang: Lang): string {
  if (lang === 'ro') return n === 1 ? '1 poveste pe hartă' : `${formatNumber(lang, n)} ${n % 100 >= 1 && n % 100 < 20 ? 'povești' : 'de povești'} pe hartă`;
  return `${formatNumber(lang, n)} map ${n === 1 ? 'story' : 'stories'}`;
}

/** The label of a place point on the globe: "Manhattan · 12 map stories". A place without stories keeps its bare name. */
export const pointLabel = (name: string, n: number, lang: Lang): string => (n > 0 ? `${name} · ${storyCountText(n, lang)}` : name);
