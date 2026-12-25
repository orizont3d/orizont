// The storyboard as a grid in the story panel: one cell per step with its number, name, length, 2D / 3D view and
// tilt, all read from the story itself (nothing drawn by hand). A cell's still comes from
// stories/thumbs/steps/<id>/<n>-start-16x9.webp when `npm run thumbs -- --steps` has made it; without one the cell
// is text only. Each cell links to the story at that step (`?story=<id>&s=<n>`, 1-based as url-state reads it).
import { stepName, type Story } from './stories';
import type { Lang } from './types';

/** Below this tilt (degrees) the view reads as a flat map. */
export const FLAT_PITCH = 5;

export interface StoryboardCell {
  n: number;
  name: string;
  seconds: number;
  view: '2D' | '3D' | 'globe';
  pitch: number;
  bearing: number;
  href: string;
  /** The still's URL, or null while the step has none. */
  still: string | null;
}

/** `stills` is keyed `<story id>/<n>` (n 1-based, as the files are named). */
export function storyboardCells(story: Pick<Story, 'id' | 'steps'>, lang: Lang, stills: Record<string, string> = {}): StoryboardCell[] {
  return story.steps.map((st, i) => {
    const pitch = Math.round(st.cam[4] ?? 0), bearing = Math.round(st.cam[3] ?? 0);
    return {
      n: i + 1,
      name: stepName(st, lang),
      seconds: Math.round(st.duration * 10) / 10,
      view: st.projection === 'globe' ? 'globe' : pitch >= FLAT_PITCH ? '3D' : '2D',
      pitch, bearing,
      href: `?story=${encodeURIComponent(story.id)}&s=${i + 1}`,
      still: stills[`${story.id}/${i + 1}`] ?? null,
    };
  });
}
