// Projects kept in this browser only, for people without an account (C-15: nothing anonymous is written on the
// server). IndexedDB when the browser has it, memory otherwise (tests, private windows that refuse it). The panel asks
// the browser to keep this storage (navigator.storage.persist) on the first save and says what it answered.
import type { OdProjectLike } from './core';

export interface LocalProject { id: string; title: string; place: string; savedAt: string; project: OdProjectLike }
export interface LocalStore {
  list: () => Promise<LocalProject[]>;
  put: (p: OdProjectLike) => Promise<LocalProject>;
  remove: (id: string) => Promise<void>;
}

const newId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const entry = (p: OdProjectLike, now = new Date()): LocalProject => ({ id: newId(), title: p.title, place: p.place, savedAt: now.toISOString(), project: p });
const newestFirst = (a: LocalProject, b: LocalProject) => b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id);

export function memoryStore(seed: LocalProject[] = []): LocalStore {
  const rows = new Map(seed.map((r) => [r.id, r]));
  return {
    list: async () => [...rows.values()].sort(newestFirst),
    put: async (p) => { const e = entry(p); rows.set(e.id, e); return e; },
    remove: async (id) => { rows.delete(id); },
  };
}

const DB = 'od-local-projects', STORE = 'projects';
function req<T>(r: IDBRequest<T>): Promise<T> { return new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }

export function indexedDbStore(idb: IDBFactory): LocalStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => (opened ??= new Promise<IDBDatabase>((ok, no) => {
    const r = idb.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    list: async () => ((await req((await tx('readonly')).getAll())) as LocalProject[]).sort(newestFirst),
    put: async (p) => { const e = entry(p); await req((await tx('readwrite')).put(e)); return e; },
    remove: async (id) => { await req((await tx('readwrite')).delete(id)); },
  };
}

/** The browser's store, or memory when IndexedDB is missing. */
export function defaultStore(): LocalStore {
  try { if (typeof indexedDB !== 'undefined' && indexedDB) return indexedDbStore(indexedDB); } catch { /* blocked storage */ }
  return memoryStore();
}

/** Asks the browser to keep this site's storage. true / false as it answered; null when the browser has no such call. */
export async function askPersist(): Promise<boolean | null> {
  try {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!s?.persist) return null;
    if (s.persisted && (await s.persisted())) return true;
    return await s.persist();
  } catch { return null; }
}

/** The one gentle reminder after the first local save: dismissed once, remembered in this browser. */
const REMINDER = 'od-local-reminder-dismissed';
export const reminderDismissed = (): boolean => { try { return localStorage.getItem(REMINDER) === '1'; } catch { return false; } };
export const dismissReminder = (): void => { try { localStorage.setItem(REMINDER, '1'); } catch { /* storage blocked: shown again next time */ } };
