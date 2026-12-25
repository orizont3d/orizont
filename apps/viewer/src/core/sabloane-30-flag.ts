// The 30 days of the Cluj-Napoca series as templates for any place, behind `?f=sabloane-30`. OFF for every visitor:
// without the flag nothing is read, nothing is loaded, the app is as before. The link is read once as the app loads
// (app/link-flags.ts), before the app rewrites it.
import type { Story } from './stories';

export const SABLOANE_30_FLAG_ID = 'sabloane-30';
export const SABLOANE_30_FLAG: { enabled: boolean; day: number | null; place: string | null } = { enabled: false, day: null, place: null };

/** True when the query string carries `f=sabloane-30` (alone, repeated or in a comma list). `f=sabloane` is
 *  another flag and does not turn this one on. */
export function sabloane30On(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(SABLOANE_30_FLAG_ID);
}

/** The template and place a link asks for: `sablon=<day>` (1 to 30), `place=<id>` (a place id as in places/). */
export function sablonAsked(search: string): { day: number | null; place: string | null } {
  const q = new URLSearchParams(search), d = q.get('sablon') ?? '', p = q.get('place') ?? '';
  const day = /^[1-9]\d?$/.test(d) && Number(d) <= 30 ? Number(d) : null;
  return { day, place: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(p) ? p : null };
}

/** Read once from the link: on only with the flag; `sablon=` and `place=` are not read without it. */
export function readSabloane30Flag(search: string) {
  SABLOANE_30_FLAG.enabled = sabloane30On(search);
  const a = SABLOANE_30_FLAG.enabled ? sablonAsked(search) : { day: null, place: null };
  SABLOANE_30_FLAG.day = a.day; SABLOANE_30_FLAG.place = a.place;
}

/** What makes a day's story for a place, or says why there is none. */
export type DayStoryProvider = (day: number, place: string) => Promise<{ story: Story } | { skip: string }>;
let provider: DayStoryProvider | null = null;
/** Registered by the app built on top of the viewer; null takes it out (for the tests). */
export function registerDayStoryProvider(p: DayStoryProvider | null): void { provider = p; }
/** The registered provider, or null: this build has no day templates. */
export const dayStoryProvider = (): DayStoryProvider | null => provider;
