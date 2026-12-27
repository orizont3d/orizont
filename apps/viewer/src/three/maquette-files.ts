// The maquette files of a place (its landmarks, its field details, the OSM objects round a square), in this order.
// A build that holds them (the app, its places/ beside its sources) has each as its own lazy chunk, as before; a build
// that holds none (the scene engine, built from the public engine, whose places/ have no maquette file) reads them at
// run time beside the page, at places/<place>/<file>, where the story page reads its other place files (layers.json,
// vedute.json). So no city's maquettes are baked into a package that does not carry its places, and the app draws the
// same maquettes as before.
import type { Maquette } from './maquettes';

type MaquetteFile = { maquettes: Maquette[] };
/** The build's own maquette files, by `<place>/<file>`. */
export type Bundled = Record<string, () => Promise<unknown>>;
/** A place file's JSON at a path relative to the page, or null when it is not there (never thrown). */
export type ReadBeside = (path: string) => Promise<unknown>;

/** The file names, in the order the maquettes are drawn (the landmarks first, as before). */
export const MAQUETTE_FILES = ['maquettes.json', 'field-maquettes.json', 'osm-maquettes.json'] as const;

/** A file read beside the page: its JSON, or null for a missing file or one that is not JSON (an HTML fallback page).
 *  A relative path: the browser resolves it against the page's base URL; outside a page the fetch throws (null). */
export const readBeside: ReadBeside = async (path) => {
  try {
    const res = await fetch(path);
    if (!res.ok || (res.headers.get('content-type') ?? '').startsWith('text/html')) return null;
    return await res.json();
  } catch { return null; }
};

const listOf = (d: unknown): Maquette[] => {
  const m = (d as Partial<MaquetteFile> | null)?.maquettes;
  return Array.isArray(m) ? m : [];
};

/** The maquettes of `place`: from the build's own files when it lists any (`files`, null: none listed), else read
 *  beside the page with `read`. A place the build has no file for has none, and nothing is asked for it. */
export async function maquettesFrom(place: string, files: Bundled | null, read: ReadBeside): Promise<Maquette[]> {
  // a place id only, never a way out of places/
  if (!/^[a-z0-9-]+$/.test(place)) return [];
  const lists = await Promise.all(MAQUETTE_FILES.map(async (name) => {
    if (files) { const load = files[`${place}/${name}`]; return load ? listOf(await load()) : []; }
    return listOf(await read(`places/${place}/${name}`));
  }));
  return lists.flat();
}

/** The build's files by `<place>/<file>`, from the globs' paths (…/places/<place>/<file>); null when there is none. */
export function keyed(globs: Record<string, () => Promise<unknown>>[]): Bundled | null {
  const out: Bundled = {};
  for (const g of globs) for (const [path, load] of Object.entries(g)) {
    const m = /places\/([a-z0-9-]+)\/([a-z-]+\.json)$/.exec(path);
    if (m) out[`${m[1]}/${m[2]}`] = load;
  }
  return Object.keys(out).length ? out : null;
}

// the build's own files: lazy chunks, one per file (as before); none in a build whose places/ have no maquette file
const bundled = keyed([
  import.meta.glob('../../../../places/*/maquettes.json', { import: 'default' }),
  import.meta.glob('../../../../places/*/field-maquettes.json', { import: 'default' }),
  import.meta.glob('../../../../places/*/osm-maquettes.json', { import: 'default' }),
]);

/** The maquettes of a place, or none. */
export const maquettesOf = (place: string): Promise<Maquette[]> => maquettesFrom(place, bundled, readBeside);

/** Whether this build carries maquette files of its own (false: they are read beside the page). */
export const bundlesMaquettes = (): boolean => bundled !== null;
