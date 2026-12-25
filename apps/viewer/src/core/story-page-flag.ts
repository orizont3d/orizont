// Once a day is opened, the app opens the Map Stories examples' own story page, the same component (@od/story-scene:
// their scene engine and story.html's script, app/story-page-route.ts), in place of its own Story (ui/PlayStory.tsx),
// corner (ui/PlayCorner.tsx) and Video (ui/ClipPreview.tsx over its map). The app's old Story is hidden, not deleted:
// only a dev build opens it, with `?f=story-vechi`; the public build never does. The link is read once as the app
// loads (app/link-flags.ts).
export const STORY_PAGE_FLAG_ID = 'story-ca-exemplele';
/** The dev-only way back to the app's old Story (hidden, not deleted). */
export const STORY_OLD_FLAG_ID = 'story-vechi';
export const STORY_PAGE_FLAG = { enabled: true };

const flagsOf = (search: string) => new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase());
/** True when the query string carries `f=story-ca-exemplele` (alone, repeated or in a comma list): the old switch, kept
 *  so its links still read, with no effect of its own now. */
export function storyPageOn(search: string): boolean {
  return flagsOf(search).includes(STORY_PAGE_FLAG_ID);
}
/** True when a dev build is asked for the app's old Story (`?f=story-vechi`); never in the public build. */
export function oldStoryOn(search: string, publicBuild = import.meta.env.VITE_PUBLIC === '1'): boolean {
  return !publicBuild && flagsOf(search).includes(STORY_OLD_FLAG_ID);
}

const APP_OWN = ['export', 'cut', 'clipAt', 'cover', 'play', 'zi', 'studio', 'shared', 'tour'];

/** The story a link opens as the examples' page (`?story=<id>`), else null: the app's own links, and the old Story in a
 *  dev build (`?f=story-vechi`), stay with the app. */
export function storyPageRoute(search: string, publicBuild = import.meta.env.VITE_PUBLIC === '1'): string | null {
  if (oldStoryOn(search, publicBuild)) return null;
  const q = new URLSearchParams(search), id = q.get('story');
  return id && !APP_OWN.some((k) => q.has(k)) ? id : null;
}
