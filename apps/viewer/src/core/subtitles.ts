// The clip's subtitles as a file beside it: each step's text, numbers filled, cut into cues of at most two short
// lines spread over the step's time in proportion to their length, as WebVTT and SubRip (the platforms take one
// or the other). A step's `sub`, when given, stands for its text. Times follow the exported story (clipStory /
// cutStory).
import { endsOnCut, lineOutOf } from './story-ending';
import { plainMarks } from './marks';
import { chunks, cueSeconds } from './reading';
export { chunks, cueSeconds, readingSeconds, readableStory, CUE_MIN, READ_CPS } from './reading';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';
import { isShort, lineSlots } from './short-lines';
import { endingFlyOf } from './ending';
import type { Lang } from './types';

export interface Cue { start: number; end: number; text: string }

const GAP = 0.08; // seconds between two cues, so players do not merge them
/** Seconds a day's last short line stays into the ending. It goes with the step's cards over the fly-out's first half
 *  second (core/ending.ts ENDING.cardsOut; written here so the ending's module stays in its own chunk, the test holds
 *  them equal), whatever the fly-out. */
export const LAST_LINE_RIDES = 0.5;
export const lastLineRides = (story: Pick<Story, 'clip' | 'day' | 'place'>) => lineOutOf(story, LAST_LINE_RIDES);

export function cuesOf(story: Story, manifest: Manifest | null, lang: Lang): Cue[] {
  // A clip in short text says its lines, at their own moments (core/short-lines.ts); the last one to the end. A day's
  // last line goes with the step's cards at the fly-out's start (ui/clip-overlay.ts prepareClipEnd lineOut), its cue
  // as long as the line is on screen.
  if (isShort(story)) {
    const slots = lineSlots(story), total = story.steps.reduce((a, st) => a + st.duration, 0);
    // (A last line that leaves before the clip's end, its own `to`, rides nothing.)
    const ride = (l: (typeof slots)[number], i: number) => (story.day > 0 && !endsOnCut(story) && i === slots.length - 1 && l.end >= total - 1e-6 ? lastLineRides(story) : 0);
    // The clip's last cue, under the fly-out with nothing after it, is held as long as its reading needs (CPS_MAX),
    // within the fly-out.
    const fly = story.day > 0 && !endsOnCut(story) ? endingFlyOf(story) : 0;
    return slots.map((l, i) => {
      const text = chunks(plainMarks(fillNumbers(l.text[lang], manifest, lang))).join('\n');
      let end = Math.max(l.start + 0.1, l.end + ride(l, i) - GAP);
      if (ride(l, i) > 0) end = Math.min(total + fly - GAP, Math.max(end, l.start + text.replace(/\n/g, ' ').length / CPS_MAX + GAP));
      return { start: l.start, end, text };
    });
  }
  const cues: Cue[] = [];
  let at = 0;
  for (const st of story.steps) {
    // The step's "Used for" line said too, after its text (the transcript, the captions).
    const said = [(st.sub ?? st.text)[lang] ?? '', st.use?.[lang] ?? ''].filter(Boolean).join(' ');
    const parts = chunks(plainMarks(fillNumbers(said, manifest, lang)));
    // Each cue its reading time, the step's spare time shared in proportion (the step is at least that long, see
    // readableStory).
    const need = parts.reduce((a, p) => a + cueSeconds(p), 0) || 1;
    let t = at;
    for (const p of parts) {
      const d = (st.duration * cueSeconds(p)) / need;
      cues.push({ start: t, end: Math.max(t + 0.1, t + d - GAP), text: p });
      t += d;
    }
    at += st.duration;
  }
  return cues;
}

/** The cue on screen at `t` seconds; none in the gaps. */
export const cueAt = (cues: Cue[], t: number): Cue | null => cues.find((c) => t >= c.start && t < c.end) ?? null;

const stamp = (s: number, sep: string) => {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};

export const toVtt = (cues: Cue[]) => `WEBVTT\n\n${cues.map((c, i) => `${i + 1}\n${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;
export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');

/** The most characters a second a cue may ask a viewer to read (the platforms' and broadcasters' common
 *  ceiling, 17), the line break counted as a space. */
export const CPS_MAX = 17;
export const cueCps = (c: Cue) => c.text.replace(/\n/g, ' ').length / Math.max(0.001, c.end - c.start);
/** The cues read faster than CPS_MAX (none: the file is fit to publish). */
export const tooFast = (cues: Cue[]) => cues.filter((c) => cueCps(c) > CPS_MAX);
