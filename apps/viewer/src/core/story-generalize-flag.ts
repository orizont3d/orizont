// A story's own threshold of generalization by scale (`generalize.detailMinZoom` in the story file, core/generalize.ts
// StoryGeneralize) reaches the drawing for every visit at launch when STORY_GENERALIZE_DEFAULT is true. With it false,
// only for a visit with `?f=prag-poveste` (alone, repeated or in a comma list); without it every story draws with its
// theme's threshold, as before.
import type { StoryGeneralize } from './generalize';

export const STORY_GENERALIZE_FLAG = 'prag-poveste';

/** True = the stories' own thresholds for every visitor at launch. */
export const STORY_GENERALIZE_DEFAULT = true;

/** True when the stories' own thresholds are on for this link: on at launch, else when the query string turns them on. */
export function storyGeneralizeOn(search: string, byDefault: boolean = STORY_GENERALIZE_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(STORY_GENERALIZE_FLAG);
}

/** Read once at load (the app rewrites the link as Play moves). */
export const STORY_GENERALIZE_ON = typeof window !== 'undefined' && !!window.location && storyGeneralizeOn(window.location.search);

/** The story's say on the threshold, for generalizeTheme: null without the flag, or when the story sets none. */
export const storyThreshold = (story: StoryGeneralize | null | undefined, on: boolean = STORY_GENERALIZE_ON): StoryGeneralize | null =>
  on && story?.generalize ? { generalize: story.generalize } : null;
