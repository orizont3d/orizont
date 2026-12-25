// A lazy part that fails to load (the files changed after a new version was published, or the connection dropped)
// is not "a bug": the message says what happened and that a reload fetches the new version. Recognises the browsers' own
// wordings for a failed dynamic import and a failed chunk. Pure.
export const isChunkError = (message: string): boolean =>
  /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading chunk [\w-]+ failed|loading css chunk/i.test(message);

export const CHUNK_BODY = {
  ro: 'O parte a hărții nu s-a putut încărca; probabil a apărut o versiune nouă sau conexiunea s-a întrerupt. Reîncarcă pagina; vederea rămâne în link.',
  en: 'A part of the map could not be loaded; probably a new version came out or the connection dropped. Reload the page; the view stays in the link.',
};

// After a new version is published, the page a visitor still has open asks for parts that are gone. One automatic
// reload fetches the new version, with no message. Guarded in this tab's session storage (the key below, one time per
// page path per RELOAD_EVERY_MS) so it can never loop: a second failure within that time is said instead (the notice,
// or the card of ui/ErrorBoundary.tsx). No reload when the browser says it is offline (a reload would only show its
// offline page) or when the storage cannot be read (no guard, no reload).
export const RELOAD_KEY = 'od-reload-after-update';
export const RELOAD_EVERY_MS = 10 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export interface ReloadEnv { store?: Store | null; path?: string; now?: number; online?: boolean; reload?: () => void }

/** Reloads the page once for a part that did not load; true when it did (the caller then says nothing). Never throws. */
export function reloadAfterUpdate(env: ReloadEnv = {}): boolean {
  try {
    const store = env.store !== undefined ? env.store : (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    const online = env.online ?? (typeof navigator === 'undefined' || navigator.onLine !== false);
    if (!store || !online) return false;
    const path = env.path ?? location.pathname;
    const now = env.now ?? Date.now();
    let seen: Record<string, number> = {};
    try { const v = JSON.parse(store.getItem(RELOAD_KEY) ?? '{}') as unknown; if (v && typeof v === 'object') seen = v as Record<string, number>; } catch { /* unreadable: started again */ }
    const last = seen[path];
    if (typeof last === 'number' && now - last >= 0 && now - last < RELOAD_EVERY_MS) return false;
    seen[path] = now;
    store.setItem(RELOAD_KEY, JSON.stringify(seen));
    if (store.getItem(RELOAD_KEY) === null) return false;   // not kept: no guard, no reload
    (env.reload ?? (() => location.reload()))();
    return true;
  } catch { return false; }
}
