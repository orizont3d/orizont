// "Keep on this device": a file the visitor opened lives in memory for the visit; only when they press "Keep on this
// device" is its layer written to this browser's IndexedDB, and "Delete" removes it again. Nothing here talks to a
// server: the store is the browser's own, on this device only. A small adapter (KeepStore) so the tests run on an
// in-memory store (no fake-indexeddb in the dependencies). Reading what was kept never creates the database: a visitor
// who never kept a file has nothing written by us.
import type { UserSource } from '@orizont3d/core/userdata/source';
import type { ParsedLayer } from '@orizont3d/core/userdata/types';

export interface KeptFile {
  /** One per file content (its SHA-256), so keeping the same file twice keeps it once. */
  key: string;
  /** ISO time it was kept; shown in the panel. */
  savedAt: string;
  parsed: ParsedLayer;
  source: UserSource;
}

export interface KeepStore {
  list(): Promise<KeptFile[]>;
  put(f: KeptFile): Promise<void>;
  remove(key: string): Promise<void>;
}

/** The tests' store, and the fallback when the browser has no IndexedDB (nothing survives a reload then). */
export function memoryStore(): KeepStore {
  const m = new Map<string, KeptFile>();
  return {
    list: async () => [...m.values()].map((f) => structuredClone(f)),
    put: async (f) => { m.set(f.key, structuredClone(f)); },
    remove: async (key) => { m.delete(key); },
  };
}

export const DB_NAME = 'od-your-data';
const STORE = 'files';

const done = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** IndexedDB on this device. `create` false: a database that does not exist yet stays absent (the upgrade is aborted). */
function open(idb: IDBFactory, create: boolean): Promise<IDBDatabase | null> {
  return new Promise((res, rej) => {
    const req = idb.open(DB_NAME, 1);
    let aborted = false;
    req.onupgradeneeded = () => {
      if (!create) { aborted = true; req.transaction?.abort(); return; }
      req.result.createObjectStore(STORE, { keyPath: 'key' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => (aborted ? res(null) : rej(req.error));
    req.onblocked = () => rej(new Error('blocked'));
  });
}

export function idbStore(idb: IDBFactory | undefined = typeof indexedDB !== 'undefined' ? indexedDB : undefined): KeepStore {
  if (!idb) return memoryStore();
  const tx = async <T>(create: boolean, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => {
    const db = await open(idb, create);
    if (!db) return undefined;
    try {
      const t = db.transaction(STORE, mode);
      const r = await done(f(t.objectStore(STORE)));
      await new Promise<void>((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); if (mode === 'readonly') res(); });
      return r;
    } finally { db.close(); }
  };
  return {
    list: async () => ((await tx(false, 'readonly', (s) => s.getAll() as IDBRequest<KeptFile[]>)) ?? []),
    put: async (f) => { await tx(true, 'readwrite', (s) => s.put(f)); },
    remove: async (key) => { await tx(false, 'readwrite', (s) => s.delete(key)); },
  };
}

let store: KeepStore | null = null;
/** The store the app uses (IndexedDB); `setKeepStore` swaps it in the tests. */
export const keepStore = (): KeepStore => (store ??= idbStore());
export const setKeepStore = (s: KeepStore | null) => { store = s; };

/** The key of a layer's file: its content hash when the reader took one, else its name and size. */
export const keepKey = (source: UserSource, parsed: ParsedLayer) => (source.contentHash ? `h${source.contentHash.slice(0, 32)}` : `n${parsed.name}:${parsed.stats.kept}`);
