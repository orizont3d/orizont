// Where the data files live: relative paths resolve against VITE_DATA_BASE (the object store in production) or the
// page itself (data/ next to the app, locally). Absolute URLs pass through. The store holds the places at its root
// (<base>/<place>/...), so the local "data/" prefix is dropped there. The store's base always ends in "/", or a
// relative path would replace its last segment (".../v1" + "x" = ".../x").
import { flagsOf } from './flagged-modules';
const store = () => { const b = import.meta.env.VITE_DATA_BASE as string | undefined; return b ? (b.endsWith('/') ? b : `${b}/`) : undefined; };
const base = () => store() || (typeof window !== 'undefined' ? window.location.href : 'http://localhost/');
// On the store the data files live under a build that never changes (<place>/b/<build>/<file>, cached a year); the
// place's manifest, the one mutable file, says where (`paths`, plain -> versioned, relative to the place). Until a
// place's manifest has arrived, or for a file it does not list, or locally (no `paths` in a local manifest), the plain
// path is asked, as before.
const versioned = new Map<string, string>();
/** Takes the `paths` of a place's manifest (core/manifest.ts calls it when the manifest arrives). */
/** The files each place's manifest lists (its layers' `files`), so an optional file the place does not have is never
 *  asked for (a 404 in the console of the public app: canal.geojson, gazetteer.json). */
const listed = new Map<string, Set<string>>();
/** Whether the place's manifest lists the file: true / false, or null while its manifest is not in. */
export const listedFile = (place: string, name: string): boolean | null => (listed.has(place) ? listed.get(place)!.has(name) : null);
/** The same question on a manifest in hand. */
export const manifestLists = (manifest: Record<string, { files?: Record<string, string> }> | null | undefined, name: string): boolean =>
  Object.values(manifest ?? {}).some((e) => !!e?.files && name in e.files);

export function registerDataPaths(place: string, manifest: Record<string, { paths?: Record<string, string>; files?: Record<string, string> }> | null | undefined): number {
  let n = 0;
  if (manifest) listed.set(place, new Set(Object.values(manifest).flatMap((e) => Object.keys(e?.files ?? {}))));
  for (const entry of Object.values(manifest ?? {})) {
    for (const [plain, path] of Object.entries(entry?.paths ?? {})) {
      // only a path inside the place's own folder, never a way out of it
      if (typeof path !== 'string' || path.includes('..') || path.startsWith('/') || /^[a-z]+:/i.test(path)) continue;
      versioned.set(`${place}/${plain}`, `${place}/${path}`);
      n++;
    }
  }
  return n;
}
export const clearDataPaths = () => { versioned.clear(); listed.clear(); };
const resolveStore = (path: string) => { const rel = path.replace(/^(\.\/)?data\//, ''); return versioned.get(rel) ?? rel; };
// Locally, `?tc=buildings.pmtiles,noise-pa.pmtiles` reads those files from data/<place>/_tiling-candidat/
// (pipeline/tiling_candidate.py) instead of the place's own; never on the store.
const candidateFiles = () => (typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('tc') ?? '').split(',').filter((f) => /^[\w.-]+$/.test(f)));
const resolveLocal = (path: string) => {
  const m = /^(\.\/)?data\/([\w-]+)\/([\w.-]+)$/.exec(path);
  return m && candidateFiles().includes(m[3]) ? `data/${m[2]}/_tiling-candidat/${m[3]}` : path;
};
export const dataUrl = (path: string) => (path.startsWith('http') ? path : new URL(store() ? resolveStore(path) : resolveLocal(path), base()).href);

/** A source marked private in place.json (its licence unanswered) is never published, so a build reading the store
 *  leaves it out: no module offers it, the catalog does not list it, the map does not ask for it. Locally it stays
 *  usable. */
/** A source with `flag` is shown only on a visit that asks for it (`?f=<flag>`, core/flagged-modules.ts). */
const flagOn = (flag: string | undefined) => !flag || (typeof location !== 'undefined' && flagsOf(location.search).includes(flag));
export const sourceShown = (src: { private?: boolean; flag?: string } | undefined) => !!src && !(src.private && !!store()) && flagOn(src.flag);
