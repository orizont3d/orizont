// The last story opened on this browser: the list scrolls to it and marks it, so a returning visitor finds the place
// they left. Storage may be off (private window): then nothing is kept and nothing breaks.
export const LAST_STORY_KEY = 'od-last-story';

export function readLastStory(storage: Pick<Storage, 'getItem'> | null = safe()): string | null {
  try { return storage?.getItem(LAST_STORY_KEY) || null; } catch { return null; }
}
export function saveLastStory(id: string, storage: Pick<Storage, 'setItem'> | null = safe()): void {
  try { storage?.setItem(LAST_STORY_KEY, id); } catch { /* storage off */ }
}
function safe(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
