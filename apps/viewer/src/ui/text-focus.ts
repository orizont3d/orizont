// The clip's text comes into focus as a camera pulls focus, instead of a plain fade: a
// card enters blurred (about 10 px at 1080p) and sharpens to 0 while its opacity rises, over FOCUS_IN.seconds. Asked by
// the story (`clip.textIn: "blur"`); without it the cards keep their plain cross-fade (ui/clip-card.ts cardAlphas).
// Every value here is a function of the card's age on the clip's clock (the export's frame time, the Play preview's
// clip time), never of the wall clock, so the same frame comes out the same on every render. Reduced motion: a short
// fade, no blur.
import { EASE } from '../core/ease';

export type TextIn = 'fade' | 'blur';

export const FOCUS_IN = {
  /** Seconds the incoming card takes to come into focus (0.4-0.6 s in the idea; 0.5). */
  seconds: 0.5,
  /** The blur the card starts from, in px at a 1080 px tall frame (8-12 px in the idea), scaled with the frame. */
  blurPx: 10,
  /** Seconds the old card takes to leave first (CARD_FADE's half, as the plain cross-fade). */
  out: 0.25,
  /** Reduced motion: the old card out and the new one in, each over this many seconds, no blur. */
  reduced: 0.1,
} as const;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** The two cards at `age` seconds into a step in the focus-in mode: the old card's and the new card's opacity and the
 *  new card's blur in px for a frame `frameH` px tall. `first`: the clip's first card comes in from nothing. `motion`
 *  false (reduced motion): a short fade, never a blur. */
export function cardFocus(age: number, first: boolean, motion: boolean, frameH: number): { prev: number; now: number; blur: number } {
  if (!motion) {
    const d = FOCUS_IN.reduced;
    if (first) return { prev: 0, now: clamp01(age / d), blur: 0 };
    return { prev: clamp01(1 - age / d), now: clamp01((age - d) / d), blur: 0 };
  }
  const start = first ? 0 : FOCUS_IN.out;
  const k = EASE.out(clamp01((age - start) / FOCUS_IN.seconds));
  return {
    prev: first ? 0 : clamp01(1 - age / FOCUS_IN.out),
    now: k,
    blur: (1 - k) * FOCUS_IN.blurPx * (frameH / 1080),
  };
}

/** A short line's blur `since` seconds after it started coming in (core/short-lines.ts: its opacity rises over
 *  LINE_FADE meanwhile), for a frame `frameH` px tall: from FOCUS_IN.blurPx to none over FOCUS_IN.seconds, the cards'
 *  curve; 0 under reduced motion and once in focus. */
export function lineFocus(since: number, motion: boolean, frameH: number): number {
  if (!motion || since >= FOCUS_IN.seconds) return 0;
  return (1 - EASE.out(clamp01(since / FOCUS_IN.seconds))) * FOCUS_IN.blurPx * (frameH / 1080);
}

/** The link's say over the story's (`textIn=blur` or `textIn=fade`, for a look in Play and the export before the story
 *  is written): undefined when the link says nothing. */
export function textInOfLink(search: string): TextIn | undefined {
  const v = new URLSearchParams(search).get('textIn');
  return v === 'blur' || v === 'fade' ? v : undefined;
}

/** The canvas filter for a blur of `px` (none under a twentieth of a pixel: nothing to see, and no filter cost). */
export const focusFilter = (px: number) => (px > 0.05 ? `blur(${px.toFixed(2)}px)` : 'none');
