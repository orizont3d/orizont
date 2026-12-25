// How long a text takes to read on screen (the cues and the ending went by too fast), one pure
// source for the tour, the Play preview, the export and the clip's cards: 1.5 s to find the text, then 15 characters
// a second; a step at least as long as its card needs (its title, its text and its key line, all on screen for the
// whole step). The cues (cut at sentences, each timed the same way) stay for the .srt / .vtt files and the old burned
// subtitle (`card=subtitle`). Small and without imports.
import type { Story } from './stories';

const LINE = 42; // characters per line (the usual broadcast limit)
/** Reading time (the cues went by too fast): 1.5 s to find a cue, then 15 characters a second. */
export const CUE_MIN = 1.5, READ_CPS = 15;
export const cueSeconds = (text: string) => CUE_MIN + text.replace(/\n/g, ' ').length / READ_CPS;

/** The one rule for how long a line stays on screen, the longest of three measures: 1.5 s to find it, its words at 3 a
 *  second (R6), its characters at 17 a second (the subtitle files' CPS_MAX). `by` names the measure that binds. The
 *  pacing above (`cueSeconds`, 15 characters a second) stays the stricter pacing of the cards. */
export const READ_RULE = { floor: 1.5, wordsPerSecond: 3, charsPerSecond: 17 } as const;
export function readNeed(text: string): { seconds: number; words: number; chars: number; by: 'floor' | 'words' | 'chars' } {
  // the stress marks out, each {layer.key} six characters and one word (filled later), a newline a space
  const t = text.replace(/\*\*|\[\[|\]\]/g, '').replace(/\{[^}]*\}/g, '000000').replace(/\n/g, ' ').trim();
  const words = t.split(/\s+/).filter(Boolean).length, chars = t.length;
  const w = words / READ_RULE.wordsPerSecond, c = chars / READ_RULE.charsPerSecond;
  const seconds = Math.max(READ_RULE.floor, w, c);
  return { seconds, words, chars, by: seconds === w ? 'words' : seconds === c ? 'chars' : 'floor' };
}

/** Words wrapped into lines of at most `max` characters. */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > max) { lines.push(line); line = ''; }
    line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** A text cut into cues of at most two lines of `max` characters (a cue ends only at a sentence's
 *  end, or, for a sentence too long for two lines, at a semicolon, colon or comma; never inside a short sentence;
 *  words only as the last resort). Whole sentences that fit together share a cue. */
export function chunks(text: string, max = LINE): string[] {
  const fits = (t: string) => wrap(t, max).length <= 2;
  // A long piece split at the strongest marks first (; and :), then at commas, then by words; parts joined back
  // while they fit.
  const split = (t: string, marks: RegExp[]): string[] => {
    if (fits(t)) return [t];
    if (!marks.length) return wrap(t, max).reduce<string[]>((acc, l, k) => (k % 2 ? (acc[acc.length - 1] += ` ${l}`, acc) : [...acc, l]), []);
    const parts = t.split(marks[0]).flatMap((p) => split(p, marks.slice(1)));
    const joined: string[] = [];
    for (const p of parts) { const last = joined[joined.length - 1]; if (last !== undefined && fits(`${last} ${p}`)) joined[joined.length - 1] = `${last} ${p}`; else joined.push(p); }
    return joined;
  };
  // Whole sentences share a cue while they fit; a long sentence keeps its parts to itself.
  const out: string[] = [];
  let lastWhole = false;
  for (const sentence of text.split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const whole = fits(sentence);
    const last = out[out.length - 1];
    if (whole && lastWhole && last !== undefined && fits(`${last} ${sentence}`)) out[out.length - 1] = `${last} ${sentence}`;
    else out.push(...split(sentence, [/(?<=[;:])\s+/, /(?<=,)\s+/]));
    lastWhole = whole;
  }
  return out.map((c) => wrap(c, max).join('\n'));
}

/** The time a step's card needs on screen: everything it shows (the title, the text, the key line) read together, 1.5 s
 *  plus 15 characters a second. Numbers in the text count as six characters (filled later), a mark `[1]` as " (1)". */
export function readingSeconds(...parts: (string | undefined)[]): number {
  const text = parts.filter(Boolean).join(' ').replace(/\{[^}]*\}/g, '000000').replace(/\s?\[(\d)\]/g, ' ($1)');
  return cueSeconds(text);
}

/** The story with every step at least as long as its card takes to read, in either language (one source for the tour,
 *  the Play preview and the export). */
export function readableStory<S extends Story>(story: S): S {
  // A clip that says only its short lines (core/short-lines.ts) is timed by them, line by line (its story's
  // test checks each one has its reading time); the long texts are read in the app, at the reader's pace.
  if (story.clip?.text === 'short') return story;
  let changed = false;
  const steps = story.steps.map((st) => {
    // A card that waits (`cardAfter`) has that much less of the step to be read in.
    const need = (st.cardAfter ?? 0) + Math.max(...(['ro', 'en'] as const).map((l) => readingSeconds(st.title?.[l], st.text[l], st.sub?.[l], st.use?.[l])));
    if (need <= st.duration) return st;
    changed = true;
    return { ...st, duration: Math.ceil(need * 2) / 2 };
  });
  return changed ? { ...story, steps } : story;
}
