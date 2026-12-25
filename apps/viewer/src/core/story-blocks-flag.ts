// The public scroll story over story-blocks. With `?f=story-blocks` (also in a list: `?f=poduri,story-blocks`), a
// story opened for reading (`mode=scroll`) is the story-blocks sidecar (ui/story-blocks/Blocks.tsx SidecarView): the
// steps as text panels scrolling beside the map, and the panel in view drives the map to its step (Mapbox
// scrollytelling, Esri StoryMaps sidecar). Read once as the app loads (app/link-flags.ts sets `enabled`), before the
// app rewrites the link.
import type { Story } from './stories';
import { blocksOf, type SidecarBlock } from './story-blocks/model';

export const STORY_BLOCKS_FLAG_ID = 'story-blocks';
export const STORY_BLOCKS_FLAG = { enabled: false };

/** True when the query string carries `f=story-blocks` (alone, repeated or in a comma list). */
export function storyBlocksOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(STORY_BLOCKS_FLAG_ID);
}

/** The sidecar a story is read through: its own first sidecar block when it has one, else every step, text on the
 *  left (stories are frozen: nothing is written into the file). */
export function scrollBlockOf(story: Story): SidecarBlock {
  const own = blocksOf(story).find((b): b is SidecarBlock => b.type === 'sidecar');
  return own ?? { type: 'sidecar', id: 'scroll', side: 'left' };
}

/** The story step a scroll panel stands for (the sidecar may show a subset of the steps), or null when out of range. */
export function scrollStepOf(story: Story, block: SidecarBlock, panel: number): number | null {
  const steps = block.steps ?? story.steps.map((_, k) => k);
  const i = steps[panel];
  return i === undefined || i < 0 || i >= story.steps.length ? null : i;
}
