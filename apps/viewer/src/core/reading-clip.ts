// SPDX-License-Identifier: Apache-2.0
// The reading's clip: the clip's story (paced, its lines) with EVERY step of the story kept, so a step's index in
// the page is its index here. The video drops the steps marked `clip: false` (core/video-timeline/clip-story.ts);
// the reading shows them, and with the video's indices every step after the first such one got another step's state.
// Those steps are marked, and draw nothing of the clip.
import type { Story } from './stories';
import { clipStory } from './video-timeline';

const READING = '__readingOnly';
export function readingClip<S extends Story>(s: S): S {
  const all = { ...s, steps: s.steps.map((st) => (st.clip === false ? { ...st, clip: undefined, [READING]: true } : st)) } as S;
  return clipStory(all) as S;
}
export const readingOnly = (st: unknown): boolean => !!(st as Record<string, unknown> | null)?.[READING];

/** The step the map shows and the share of its clip read, from the page's scroll (`progress` in steps: 2.0 the third
 *  card in the middle of the list, `step` the card closest to the middle), as the examples read a step without a hold:
 *  the step's clip runs while its card goes from half a card below the middle to half a card above it. */
export function readingShare(progress: number, step: number): number {
  return Math.max(0, Math.min(1, progress - step + 0.5));
}
