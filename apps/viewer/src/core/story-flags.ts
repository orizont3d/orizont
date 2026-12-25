// The feature switches a story asks for in its own `flags` are on in the app's Play too, not only in the export. The
// open story sets them (app/use-open-story.ts) as it renders, before the map applies a step; the readers ask
// `storyFlagOn` beside the link (`?f=` keeps working on its own, for a look outside the story).

/** The switches the app knows by a story's `flags` (every published story's flags must be one of these:
 *  core/story-flags.test.ts). */
export const KNOWN_STORY_FLAGS = ['zi20-tabla', 'apa-z26'] as const;

let active: readonly string[] = [];

const norm = (f: string) => f.trim().toLowerCase();

/** The open story's flags (none when no story is open). Idempotent: the same list twice changes nothing. */
export function setStoryFlags(flags: readonly string[] | null | undefined): void {
  const next = (flags ?? []).map(norm).filter(Boolean);
  if (next.length === active.length && next.every((f, i) => f === active[i])) return;
  active = next;
}

/** Whether the open story asks for this switch. */
export const storyFlagOn = (flag: string): boolean => active.includes(norm(flag));

/** The open story's flags, as set. */
export const storyFlags = (): readonly string[] => active;

/** The link's `f` values without a story's own switches (KNOWN_STORY_FLAGS) other than `keep` (the story the link
 *  opens): a story's switches, put in its link as it opens (app/story-page-route.ts missingFlags), do not follow the
 *  reader back to the app or into the next story. Other switches stay as they came, in their order. */
export function linkFlags(search: string, keep: readonly string[] = []): string[] {
  const own = new Set<string>(KNOWN_STORY_FLAGS), kept = new Set(keep.map(norm));
  return new URLSearchParams(search).getAll('f').map((v) => v.split(',').map((x) => x.trim()).filter((x) => x && (!own.has(norm(x)) || kept.has(norm(x)))).join(',')).filter(Boolean);
}
