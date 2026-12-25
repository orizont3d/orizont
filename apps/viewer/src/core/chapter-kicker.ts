// The chapter's small label over the cue box ("1 · What is on the map?"). A step names its chapter (`step.chapter`:
// {en, ro}); the label stays for every step that carries the same text and fades only where the chapter changes (0.3
// s), so the viewer sees where they are in the story without a card of its own. Pure: the clock;
// ui/clip-overlay/chapter-kicker.ts draws it.
import type { Story } from './stories';
import type { Lang } from './types';
import { isBistro } from './bistro-style';

export const KICKER_FADE = 0.3;
export interface Kicker { text: Record<Lang, string>; alpha: number }
const same = (a?: Record<Lang, string>, b?: Record<Lang, string>) => !!a && !!b && a.en === b.en && a.ro === b.ro;
/** The chapter label at `time` (seconds into the clip) and its opacity: 0 to 1 over 0.3 s at the first step of a chapter (at once when `fade` is false), 1 to 0 over the last 0.3 s of its last step. null outside a chapter. */
/** `first` (the story's `clip.chapterOnFirst`) lets the clip's first step carry its chapter too. */
export function kickerAt(clip: Pick<Story, 'steps'> & { theme?: string }, time: number, fade = true, first = false): Kicker | null {
  const spans: { start: number; end: number; chapter?: Record<Lang, string>; show?: [number, number]; over?: { text: Record<Lang, string>; show: [number, number] } }[] = [];
  let t = 0;
  // Never on the cover (the clip's first step: its title and thesis); chapter 1 starts on the first data step
  for (const st of clip.steps) { if (st.clip === false) continue; spans.push({ start: t, end: t + st.duration, chapter: spans.length === 0 && !first ? undefined : st.chapter, show: (st as { chapterShow?: [number, number] }).chapterShow, over: (st as { chapterOver?: { text: Record<Lang, string>; show: [number, number] } }).chapterOver }); t += st.duration; }
  let i = spans.findIndex((s, k) => time >= s.start && (time < s.end || k === spans.length - 1));
  // A step's `chapterOver` replaces its label inside its window (its own seconds), fading in and out over the
  // usual 0.3 s; the step's own chapter before and after it
  if (i >= 0 && spans[i].over) {
    const o = spans[i].over!, u = time - spans[i].start;
    if (u >= o.show[0] && u <= o.show[1]) return { text: o.text, alpha: fade ? Math.max(0, Math.min(1, (u - o.show[0]) / KICKER_FADE, (o.show[1] - u) / KICKER_FADE)) : 1 };
  }
  if (i < 0 || !spans[i].chapter) return null;
  const ch = spans[i].chapter!;
  // A step's `chapterShow` [from, to] (its own seconds) keeps its label to that window, fading in and out over the
  // usual 0.3 s
  const win = spans[i].show;
  if (win) {
    const u = time - spans[i].start;
    if (u < win[0] || u > win[1]) return null;
    return { text: ch, alpha: fade ? Math.max(0, Math.min(1, (u - win[0]) / KICKER_FADE, (win[1] - u) / KICKER_FADE)) : 1 };
  }
  let from = i, to = i;
  while (from > 0 && same(spans[from - 1].chapter, ch)) from--;
  while (to < spans.length - 1 && same(spans[to + 1].chapter, ch)) to++;
  const inA = fade ? Math.min(1, (time - spans[from].start) / KICKER_FADE) : 1, outA = fade ? Math.min(1, (spans[to].end - time) / KICKER_FADE) : 1;
  i = from;
  // On the day's style the label's number is the chapter's place among the clip's own chapters, 1..n in clip order;
  // the Story keeps its own numbers
  if (isBistro(clip as { theme?: string })) {
    let n = 0; for (let k = 0; k <= from; k++) if (spans[k].chapter && (k === 0 || !same(spans[k - 1].chapter, spans[k].chapter))) n++;
    const num = (t: string) => t.replace(/^\d+ · /, `${n} · `);
    return { text: { en: num(ch.en), ro: num(ch.ro) }, alpha: Math.max(0, Math.min(1, inA, outA)) };
  }
  return { text: ch, alpha: Math.max(0, Math.min(1, inA, outA)) };
}

/** A story may ask for its chapters as the SMALL label over the cue box (`clip.chapterLabel: 'kicker'`, the eyebrow's
 *  place and style, ui/clip-short.ts), not the title at the top. `clip.chapterOnFirst`: the first step shows its
 *  chapter too. */
export const chapterSettings = (clip: { clip?: unknown } | undefined) => { const c = (clip?.clip ?? {}) as { chapterLabel?: string; chapterOnFirst?: boolean }; return { kicker: c.chapterLabel === 'kicker', first: c.chapterOnFirst === true }; };
