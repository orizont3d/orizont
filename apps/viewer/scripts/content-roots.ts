// The authored content (stories, places, story layouts) is read from this repository's own folders. An app built on the
// viewer may keep its content in folders of its own: `contentRoots` of createViewerConfig (scripts/viewer-config.ts)
// names them, and each named folder is read IN PLACE of the repository's folder of that kind. The sources are not
// changed: their globs and imports are pointed at the named folder while they are built, and the keys a glob gives stay
// the ones the code knows (`../../../../stories/<id>.json`).
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

/** Folders (absolute) read in place of the repository's own. */
export interface ContentRoots {
  /** `stories/`: <id>.json, thumbs/, snapshots/, decisions/. */
  stories?: string;
  /** `places/`: <place>/place.json and the files beside it. */
  places?: string;
  /** `tools/story-templates/layouts/`: the layout templates of the story generator. */
  layouts?: string;
  /** `data/`, served at /data by the dev server. */
  data?: string;
}

/** The two content folders the build's own plugins read. */
export interface ContentDirs { stories: string; places: string }
export const contentDirs = (root: string, roots: ContentRoots = {}): ContentDirs => ({ stories: roots.stories ?? join(root, 'stories'), places: roots.places ?? join(root, 'places') });

/** A content file's path as the repository would name it (`stories/<id>.json`), or null for a file of neither folder. */
export function contentPath(dirs: ContentDirs, file: string): string | null {
  for (const kind of ['stories', 'places'] as const) if (file.startsWith(dirs[kind] + sep)) return `${kind}/${relative(dirs[kind], file).split(sep).join('/')}`;
  return null;
}

interface Swap { from: string; to: string }
/** The folders that are swapped, as pairs of absolute paths. */
export function contentSwaps(root: string, roots: ContentRoots): Swap[] {
  const own = { stories: join(root, 'stories'), places: join(root, 'places'), layouts: join(root, 'tools/story-templates/layouts') };
  return (Object.keys(own) as (keyof typeof own)[]).flatMap((k) => (roots[k] ? [{ from: own[k], to: realpathSync(roots[k]) }] : []));
}

const posix = (p: string) => p.split(sep).join('/');
const fromDir = (dir: string, p: string) => { const r = posix(relative(dir, p)); return r.startsWith('.') ? r : `./${r}`; };
const under = (dir: string, p: string) => p === dir || p.startsWith(dir + sep);

/** A value as a JavaScript literal, with the characters that JSON leaves but code or a script tag may read otherwise escaped. */
const literal = (v: unknown) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** `code` (of the file `file`) with every glob that reaches a swapped folder pointed at the folder named for it, its keys
 *  written back as they were. Pure. */
export function withContentRoots(code: string, file: string, swaps: Swap[]): string {
  if (!swaps.length || !code.includes('import.meta.glob')) return code;
  const dir = dirname(file);
  // import.meta.glob<T>( 'one' | ['a', 'b'] , { options }); the type argument nests one level at most and holds no `<` of
  // its own outside a nested pair, which keeps the match linear on any text
  return code.replace(/import\.meta\.glob(<[^<>(]*(?:<[^<>]*>[^<>(]*)*>)?\(\s*(\[[^\]]*\]|'[^']*'|"[^"]*")\s*(,\s*\{[^{}]*\})?\s*\)/g, (whole, generic: string | undefined, arg: string, options: string | undefined) => {
    const keys = new Map<string, string>();
    const pats = [...arg.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]).map((p) => {
      const not = p.startsWith('!') ? '!' : '', path = p.slice(not.length);
      if (!path.startsWith('.')) return p;
      const abs = resolve(dir, path), s = swaps.find((x) => under(x.from, abs));
      if (!s) return p;
      const rest = posix(relative(s.from, abs)), to = fromDir(dir, s.to);
      keys.set(`${to}/`, path.slice(0, path.length - rest.length));
      return `${not}${to}/${rest}`;
    });
    if (!keys.size) return whole;
    return `Object.fromEntries(Object.entries(import.meta.glob${generic ?? ''}(${literal(pats)}${options ?? ''})).map(([k, v]) => { const s = ${literal([...keys])}.find(([to]) => k.startsWith(to)); return [s ? s[1] + k.slice(s[0].length) : k, v]; }))`;
  });
}

/** The plugin (the build, the dev server, the tests). Placed after the public build's plugins, which add their own
 *  patterns to the same globs. Typed loosely: this file imports nothing of Vite. */
export function contentRootsPlugin(root: string, roots: ContentRoots): { name: string; enforce: 'pre'; resolveId(source: string, importer: string | undefined): string | null; transform(code: string, id: string): { code: string; map: null } | null } {
  const swaps = contentSwaps(root, roots);
  return {
    name: 'od-content-roots',
    enforce: 'pre',
    // a file imported by its path (`import x from '../../stories/...json'`): the named folder's, when it has one
    resolveId(source, importer) {
      if (!swaps.length || !importer || !source.startsWith('.')) return null;
      const [path, query] = source.split('?');
      const abs = resolve(dirname(importer.split('?')[0]), path), s = swaps.find((x) => under(x.from, abs));
      const file = s && join(s.to, relative(s.from, abs));
      return file && existsSync(file) ? `${file}${query ? `?${query}` : ''}` : null;
    },
    transform(code, id) {
      const file = id.split('?')[0];
      if (!swaps.length || file.includes('/node_modules/') || !/\.(t|j)sx?$/.test(file)) return null;
      const out = withContentRoots(code, file, swaps);
      return out === code ? null : { code: out, map: null };
    },
  };
}
