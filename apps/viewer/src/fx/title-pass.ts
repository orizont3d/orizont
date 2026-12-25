// ONE CAR PARK.", a full-frame line of type between two steps: it comes in tracked wide and closes up
// (letter-spacing from `track` to 0.04 em) while it fades in, holds, fades out, on the clip's clock (the step's
// seconds `at`: [in, hold until, out]); under reduced motion it holds still at its final spacing. Drawn on the
// map's own canvas (Play and the export alike), white on a dark band so it keeps AA over any map. Pure: the card's
// opacity and spacing at a time.
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { smooth, stepAt } from './step-clock';

export interface TitlePassLook { enabled: boolean; text: Record<Lang, string> | string; /** Seconds into the step: [fade in done, hold until, gone]. */ at: [number, number, number]; /** Letter spacing at the start (em). */ track: number; /** Cap height, share of the frame's height. */ size: number }
export const TITLE_PASS: TitlePassLook = { enabled: false, text: '', at: [0.6, 2.2, 2.8], track: 0.6, size: 0.075 };

export interface TitleCard { text: string; opacity: number; spacing: number; size: number }

export function titleCardAt(look: TitlePassLook, into: number, lang: Lang, reduced = false): TitleCard | null {
  const text = typeof look.text === 'string' ? look.text : look.text[lang] ?? look.text.en;
  if (!look.enabled || !text) return null;
  const [a, h, o] = look.at;
  const opacity = into <= h ? smooth(into / Math.max(0.05, a)) : 1 - smooth((into - h) / Math.max(0.05, o - h));
  if (opacity <= 0.001) return null;
  const spacing = reduced ? 0.04 : look.track + (0.04 - look.track) * smooth(into / Math.max(0.05, h));
  // Under reduced motion only the tracking stands still; the fade stays (a change of opacity, not a movement).
  return { text, opacity, spacing, size: look.size };
}

/** The card at clip time t, from that step's `fx.titlePass`. */
export function titlePassAt(s: Pick<Story, 'steps'>, t: number, lang: Lang, reduced = false): TitleCard | null {
  const st = stepAt(s, t);
  const f = st?.fx.titlePass as Partial<TitlePassLook> | undefined;
  if (!st || !f?.enabled) return null;
  return titleCardAt({ ...TITLE_PASS, ...f, enabled: true }, st.into, lang, reduced);
}

let card: TitleCard | null = null;
export const titlePassNow = () => card;
export function setTitlePass(c: TitleCard | null) { card = c; }
