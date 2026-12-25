// A day opened from the app's own list or search goes to the examples' story page (app/story-page-route.ts), a page
// of its own; the app's Story, corner and Video do not open over its map. The story the link came with stays in the
// app (the links that are the app's own: an export, a still, a cut; core/story-page-flag.ts), and so does a story
// without a file (the tour, a story made in the browser).
import { useEffect, useRef } from 'react';
import type { Story } from '../core/stories';
import type { AppState } from '../core/types';
import { STORY_PAGE_FLAG } from '../core/story-page-flag';
import { writeState } from '../core/url-state';
import { linkFlags } from '../core/story-flags';

export function useStoryPageNav(story: Story | null | undefined, state: AppState, hold: boolean): void {
  const first = useRef(state.story);
  const live = useRef(state); live.current = state;
  useEffect(() => {
    if (!story || hold || !STORY_PAGE_FLAG.enabled || story.id === first.current) return;
    let gone = false;
    void import('../core/content').then((m) => {
      if (!gone && m.storySourceFiles[story.id]) location.assign(storyLinkFrom(writeState({ ...live.current, story: story.id, step: undefined }), story.flags));
    });
    return () => { gone = true; };
  }, [story, hold]);
}

/** The list's link to a story: the app's link with the story, without another story's own switches (`own`: this
 *  story's stay; core/story-flags.ts linkFlags). */
export function storyLinkFrom(link: string, own: readonly string[] = []): string {
  const q = new URLSearchParams(link.startsWith('?') ? link.slice(1) : link);
  const flags = linkFlags(link, own);
  q.delete('f');
  for (const f of flags) q.append('f', f);
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
}
