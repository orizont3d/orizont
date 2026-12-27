// SPDX-License-Identifier: Apache-2.0
// The reading's clip: the clip's story (paced, its lines) with EVERY step of the story kept, so a step's index in
// the page is its index here. The video drops the steps marked `clip: false` (core/video-timeline/clip-story.ts);
// the reading shows them, and with the video's indices every step after the first such one got another step's state.
// Those steps are marked, and draw nothing of the clip.
import type { Story } from '@orizont3d/viewer/core/stories';
import { clipStory } from '@orizont3d/viewer/core/video-timeline';

const READING = '__readingOnly';
export function readingClip<S extends Story>(s: S): S {
  const all = { ...s, steps: s.steps.map((st) => (st.clip === false ? { ...st, clip: undefined, [READING]: true } : st)) } as S;
  return clipStory(all) as S;
}
export const readingOnly = (st: unknown): boolean => !!(st as Record<string, unknown> | null)?.[READING];
