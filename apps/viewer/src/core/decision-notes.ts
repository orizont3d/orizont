// One note is read at a time: its label is written out, stays for its reading time (3 words a second, the format
// rules' R6, the longer of the two languages so both clips keep one clock), then leaves; the day's dot and number
// stay, so the map fills with the days. After the last one the count stands ("{n} decisions", n = the notes given,
// never a number typed by hand). Pure: every frame is a function of the step's clock; under reduced motion a label
// stands whole from its start and nothing fades.
import type { Lang } from './types';

export interface DecisionNote { day: number; at: [number, number]; label: Record<Lang, string | null> }
export interface DecisionNotesFx {
  enabled?: boolean;
  /** seconds into the step before the first note (the camera has landed, the painting is built) */
  from?: number;
  /** seconds of paper between two notes */
  pause?: number;
  notes: DecisionNote[];
  /** the closing line, `{n}` = how many notes there are */
  count?: Record<Lang, string>;
  /** seconds the count stands at least */
  countHold?: number;
}

/** R6: 3 words a second, and no label under this many seconds. */
export const WORDS_PER_SECOND = 3, NOTE_MIN_SECONDS = 1.2;
/** A label of at most this many words: read at a glance, the map stays the hero. */
export const LABEL_MAX_WORDS = 6;
/** The share of a note's time its pen takes, and the pen's longest time (s). */
export const WRITE_SHARE = 0.35, WRITE_MAX = 0.7;
const FADE = 0.3;

export const wordCount = (text: string | null | undefined) => (text ?? '').trim().split(/\s+/).filter(Boolean).length;
/** The seconds a note is given: the longer of its two labels at 3 words a second. */
export const noteSeconds = (n: DecisionNote) => Math.max(NOTE_MIN_SECONDS, Math.max(wordCount(n.label.en), wordCount(n.label.ro)) / WORDS_PER_SECOND);

export function decisionNotesOf(fx: unknown): DecisionNotesFx | null {
  const d = (fx as { decisionNotes?: DecisionNotesFx } | undefined)?.decisionNotes;
  return d && d.enabled !== false && Array.isArray(d.notes) && d.notes.length ? d : null;
}

export interface NoteSlot { day: number; start: number; end: number }
/** When each note is written and until when it is read, seconds on the step's clock, in the notes' order. */
export function decisionSchedule(d: DecisionNotesFx): NoteSlot[] {
  let t = d.from ?? 0;
  return d.notes.map((n) => { const start = t, end = start + noteSeconds(n); t = end + (d.pause ?? 0.2); return { day: n.day, start, end }; });
}
/** The seconds the step needs: every note read, then the count held. */
export function decisionSeconds(d: DecisionNotesFx): number {
  const s = decisionSchedule(d), last = s.length ? s[s.length - 1].end : d.from ?? 0;
  return last + (d.count ? (d.pause ?? 0.2) + Math.max(d.countHold ?? 0, wordCount(d.count.en.replace('{n}', '0')) / WORDS_PER_SECOND, wordCount(d.count.ro.replace('{n}', '0')) / WORDS_PER_SECOND) : 0);
}

export interface NoteNow { day: number; at: [number, number]; /** the dot and the day's number: 0 to 1 */ mark: number; /** the label as far as the pen has got ('' when the day has none in this language, or its time has passed) */ text: string; /** the whole label (its width places it, so it never moves while written) */ full: string; alpha: number }
export interface NotesNow { notes: NoteNow[]; count: { text: string; alpha: number } | null }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The notes at `u` seconds into the step. `still`: reduced motion (no pen, no fades). */
export function decisionNotesAt(d: DecisionNotesFx, u: number, lang: Lang, still = false): NotesNow {
  const slots = decisionSchedule(d), notes: NoteNow[] = [];
  d.notes.forEach((n, i) => {
    const { start, end } = slots[i];
    if (u < start) return;
    const full = n.label[lang] ?? '', mark = still ? 1 : clamp01((u - start) / FADE);
    const write = Math.min(WRITE_MAX, (end - start) * WRITE_SHARE);
    const chars = still ? full.length : Math.ceil(full.length * clamp01((u - start) / write));
    // read until its end, then gone before the next one is written (the pause is the fade)
    const alpha = u >= end ? (still ? 0 : clamp01(1 - (u - end) / Math.min(FADE, d.pause ?? 0.2))) : 1;
    notes.push({ day: n.day, at: n.at, mark, full, text: alpha > 0 ? full.slice(0, chars) : '', alpha });
  });
  const lastEnd = slots.length ? slots[slots.length - 1].end : 0, countAt = lastEnd + (d.pause ?? 0.2);
  const count = d.count && u >= countAt ? { text: d.count[lang].replace('{n}', String(d.notes.length)), alpha: still ? 1 : clamp01((u - countAt) / FADE) } : null;
  return { notes, count };
}

export interface Box { x: number; y: number; w: number; h: number }
/** Where a label stands beside its dot at `pt` (px): to the right, or to the left when the right has no room, above
 *  the dot, kept inside `safe`. `x` is the text's left edge, `y` its middle. */
export function labelPlace(pt: [number, number], textW: number, size: number, safe: Box): { x: number; y: number; left: boolean } {
  const gap = size * 0.9, left = pt[0] + gap + textW > safe.x + safe.w;
  const x = Math.min(safe.x + safe.w - textW, Math.max(safe.x, left ? pt[0] - gap - textW : pt[0] + gap));
  const y = Math.min(safe.y + safe.h - size * 0.6, Math.max(safe.y + size * 0.6, pt[1] - size * 0.7));
  return { x, y, left };
}
