// The reading's clip clock: the step's effects (the trees' bloom, a rise, a ribbon, a sweep) at the reading's moment,
// set by the same function the clip sets them with on each frame (ui/clip-state.ts): the step's start + the share read
// of it. A step read from its start to its end is the step's clip from its first second to its last, so the card's
// chart (step-chart.tsx), which follows the bloom and the ribbon, grows with the scroll. Under reduced motion no clock:
// the step as it ends (its effects shown whole, not missing).
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from '@orizont3d/viewer/core/stories';
import type { Lang } from '@orizont3d/viewer/core/types';
import { setClipState } from '@orizont3d/viewer/ui/clip-state';
import { pushTrailProgress } from '@orizont3d/viewer/map/trail-progress';
import { pushZoneDraw } from '@orizont3d/viewer/map/zone-draw';
import { readingClip } from './scene/reading-clip';

/** The step's clip ends with its chart and cards fading out: the reading never shows the clip's last 5 % (its exit). */
export const LAST_SHARE = 0.95;

export interface ReadingClock {
  /** The clip's second at step `i`, `share` (0..1) of the way through it. */
  secondOf(i: number, share: number): number;
  /** Sets the step's effects at that moment. */
  at(i: number, share: number): void;
  /** Gives the effects back their own clocks (the reading left, or a step reached without the scroll). */
  clear(): void;
}

export function readingClock(story: Story, lang: Lang, manifest: Manifest | null, reduced: boolean): ReadingClock {
  const clip = readingClip(story);
  const durs = clip.steps.map((x) => x.duration);
  const starts = durs.map((_, k) => durs.slice(0, k).reduce((a, b) => a + b, 0));
  const secondOf = (i: number, share: number) => {
    const d = durs[i] ?? 0;
    const k = reduced ? 1 : Math.max(0, Math.min(LAST_SHARE, share));
    return (starts[i] ?? 0) + Math.min(Math.max(0, d - 0.001), k * d);
  };
  return {
    secondOf,
    at(i, share) {
      try { setClipState(clip, secondOf(i, share), false, lang, manifest); } catch (e) { if (import.meta.env?.DEV) console.warn(e); }
    },
    clear() {
      try { setClipState(clip, 0, true, lang, manifest); } catch (e) { if (import.meta.env?.DEV) console.warn(e); }
      pushTrailProgress(null); pushZoneDraw(null);
    },
  };
}

/** The step the map shows and the share of its clip read, from the page's scroll (`progress` in steps: 2.0 the third
 *  card in the middle of the list, `step` the card closest to the middle), as the examples read a step without a hold:
 *  the step's clip runs while its card goes from half a card below the middle to half a card above it. */
export function readingShare(progress: number, step: number): number {
  return Math.max(0, Math.min(1, progress - step + 0.5));
}
