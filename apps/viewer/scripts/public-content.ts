// The ONE list of what the public build carries of the authored code. Promotion later = move the folder + add the id
// here. The public build (VITE_PUBLIC=1) fails when a story it ships names a module or a theme that is not public,
// when the list and the folders disagree, or when a file of a private folder reaches the bundle (publicContent below).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import type { Plugin } from 'vite';
import { contentDirs, contentPath, type ContentDirs } from './content-roots.ts';
import { publicLeftOut, publicZones, PUBLIC_PLACES } from './public-catalog.ts';

/** The modules of the launch stories (Cluj-Napoca + Manhattan, the held stories apart), with the modules those are built
 *  from (miros) and the one the free code itself reads (hazarde: the ramps of map/hazard-fx.ts). */
export const PUBLIC_MODULES = [
  'acces-parc-7', 'acces-parc-8', 'acces-parc-9', 'acoperire', 'activitati', 'ape', 'arii-in-oras', 'arii-protejate',
  'arii-protejate-tur', 'bani-orase', 'bani-vecini', 'batimetrie', 'caldura', 'cartiere-verzi', 'catarare',
  'cetateni', 'cladiri-3d', 'cladiri-an', 'cladiri-timewalk', 'contururi-cartiere', 'copaci', 'copaci-lipsa',
  'copaci-lipsa-umbra', 'crestere', 'drumuri-moto', 'energie', 'etichete-tur', 'extindere', 'frecventa',
  'geologie', 'goluri', 'harta-2022', 'hazarde', 'hexagoane', 'incendii',
  'inundatie', 'inundatii-oficiale', 'istorie', 'istorie-200k', 'istorie-50k', 'izocrone-mers', 'limite-2011',
  'limite-admin', 'limite-uat', 'limite-uat-tema', 'locuri-tur', 'marea-sunet', 'miros',
  'miros-depozit-expusi', 'miros-depozit-iarna', 'miros-depozit-primavara', 'miros-depozit-toamna',
  'miros-depozit-vara', 'miros-flori', 'miros-goluri', 'miros-verde', 'nume', 'nume-inzel', 'ortofoto',
  'ortofoto-lin', 'osm-verde', 'osm-verde-ani', 'paine-ursus', 'partii', 'recensamant', 'relief', 'relief-real',
  'retea', 'sanatate', 'satelit', 'scoli', 'sectiune-chei', 'semne-tur', 'servicii', 'sesizari-zgomot', 'smod',
  'spatii-verzi-uat', 'step-free-stations', 'tabla-hex', 'tabla-hex-stil', 'transport', 'trasee-tur', 'vedere', 'viata-deschis', 'vreme',
  'zboruri', 'zgomot', 'zgomot-acord', 'zgomot-benzi', 'zgomot-oficial', 'ziduri',
];

export const PUBLIC_THEMES = [
  'blueprint', 'cerneala', 'civic', 'civic-ani-posted', 'civic-gust', 'civic-posted', 'civic-verde-posted',
  'crosshatch', 'cybercity-posted', 'editorial', 'foaie', 'foaie-topo', 'glob-iarna', 'gotham', 'gotham-cer', 'gotham-cer-noapte',
  'ilustrata', 'jucarie', 'lake-posted', 'lowpoly', 'macheta', 'macheta-cerneala', 'manga-iarna-posted', 'manga-posted',
  'manga-toamna-posted', 'manga-vara-posted', 'noapte', 'null-zi', 'oras-noaptea', 'particule-noapte', 'pastel', 'pen-paper',
  'pen-paper-posted', 'realism-detail', 'realism-detail-noapte', 'realism-facades', 'realism-facades-noapte', 'realism-future',
  'realism-max', 'realism-max-cluj', 'realism-max-cluj-alb', 'realism-max-noapte', 'realism-simplified',
  'realism-street-bright', 'realism-street-quiet', 'realism-today', 'realism-today-noapte', 'realism-walk-posted',
  'teren-cald', 'teren-cald-posted', 'teren-cald-vedere-posted', 'teren-trasee', 'teren-turistic', 'tron', 'wireframe', 'zi-copaci',
];

/** Folders of modules/ that are not modules (the factories the public modules are built from). */
export const MODULE_HELPERS = ['_shared'];

/** The folders whose files never reach the public bundle: the one list, scripts/public-allow.json `privateDirs`. */
export const PRIVATE_DIRS: string[] = Object.keys((JSON.parse(readFileSync(join(import.meta.dirname, 'public-allow.json'), 'utf8')) as { privateDirs: Record<string, string> }).privateDirs);

const readJson = <T>(path: string): T | null => { try { return JSON.parse(readFileSync(path, 'utf8')) as T; } catch { return null; } };
const dirs = (path: string, file: string) => (existsSync(path) ? readdirSync(path).filter((d) => existsSync(join(path, d, file))).sort() : []);

/** Where a module or a theme lives, public or private; null when in neither. */
export function moduleDir(root: string, id: string): string | null {
  return ['modules'].map((d) => join(root, d, id)).find((d) => existsSync(join(d, 'index.ts'))) ?? null;
}
export function themeDir(root: string, id: string): string | null {
  return ['themes'].map((d) => join(root, d, id)).find((d) => existsSync(join(d, 'theme.json'))) ?? null;
}
/** Every theme folder, public then private: [id, folder]. */
export function allThemeDirs(root: string): [string, string][] {
  return ['themes'].flatMap((d) => dirs(join(root, d), 'theme.json').map((id): [string, string] => [id, join(root, d, id)]));
}
/** Every module folder, public then private: [id, folder]. */
export function allModuleDirs(root: string): [string, string][] {
  return ['modules'].flatMap((d) => dirs(join(root, d), 'index.ts').map((id): [string, string] => [id, join(root, d, id)]));
}

/** The strings of a value that sit under a key matching `rx` (directly or in a list under it). */
function keyed(o: unknown, rx: RegExp, key = '', out = new Set<string>()): Set<string> {
  if (typeof o === 'string') { if (rx.test(key)) out.add(o); }
  else if (Array.isArray(o)) o.forEach((v) => keyed(v, rx, key, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) keyed(v, rx, k, out);
  return out;
}

/** What a story names: the ids under its module keys (modules, everyStep, a field's layer) and its theme keys. Only the
 *  ids that are a module or a theme somewhere (public or private) count; pure. */
export function storyRefs(story: unknown, known: { modules: string[]; themes: string[] }): { modules: string[]; themes: string[] } {
  return {
    modules: [...keyed(story, /^(modules|everyStep|layer|module)$/)].filter((x) => known.modules.includes(x)).sort(),
    themes: [...keyed(story, /theme/i)].filter((x) => known.themes.includes(x)).sort(),
  };
}

export interface PublicContentReport { stories: string[]; missingModules: string[]; missingThemes: string[]; unlisted: string[]; notInFolder: string[]; extendsPrivate: string[] }

/** The check of the list against the repository: every problem by name; all lists empty = the public content is whole. */
export function checkPublicContent(root: string, content: ContentDirs = contentDirs(root)): PublicContentReport {
  const { stories: storiesDir, places: placesDir } = content;
  const left = new Set(publicLeftOut(storiesDir, placesDir));
  const known = { modules: allModuleDirs(root).map(([id]) => id), themes: allThemeDirs(root).map(([id]) => id) };
  const stories = readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => { const s = readJson<{ id?: string }>(join(storiesDir, f)); return s?.id && !left.has(s.id) ? [s as { id: string }] : []; });
  const missingModules = new Set<string>(), missingThemes = new Set<string>();
  for (const s of stories) {
    const r = storyRefs(s, known);
    for (const m of r.modules) if (!PUBLIC_MODULES.includes(m)) missingModules.add(`${m} (${s.id})`);
    for (const t of r.themes) if (!PUBLIC_THEMES.includes(t)) missingThemes.add(`${t} (${s.id})`);
  }
  for (const p of [...PUBLIC_PLACES, ...publicZones(placesDir, storiesDir)]) {
    const t = readJson<{ defaultTheme?: string }>(join(placesDir, p, 'place.json'))?.defaultTheme;
    if (t && !PUBLIC_THEMES.includes(t)) missingThemes.add(`${t} (the default theme of ${p})`);
  }
  const modFolders = dirs(join(root, 'modules'), 'index.ts'), themeFolders = dirs(join(root, 'themes'), 'theme.json');
  const unlisted = [...modFolders.filter((m) => !PUBLIC_MODULES.includes(m)).map((m) => `modules/${m}`), ...themeFolders.filter((t) => !PUBLIC_THEMES.includes(t)).map((t) => `themes/${t}`)];
  const notInFolder = [...PUBLIC_MODULES.filter((m) => !modFolders.includes(m)).map((m) => `modules/${m}`), ...PUBLIC_THEMES.filter((t) => !themeFolders.includes(t)).map((t) => `themes/${t}`)];
  const extendsPrivate = themeFolders.flatMap((t) => { const e = readJson<{ extends?: string }>(join(root, 'themes', t, 'theme.json'))?.extends; return e && !themeFolders.includes(e) ? [`themes/${t} extends ${e}`] : []; });
  return { stories: stories.map((s) => s.id).sort(), missingModules: [...missingModules].sort(), missingThemes: [...missingThemes].sort(), unlisted, notInFolder, extendsPrivate };
}

/** The problems of a report as lines (empty = none). */
export function publicContentProblems(r: PublicContentReport): string[] {
  return [
    ...r.missingModules.map((x) => `a launch story names a module that is not public: ${x}`),
    ...r.missingThemes.map((x) => `a launch story or place names a theme that is not public: ${x}`),
    ...r.unlisted.map((x) => `${x} is in the public folder but not on the list (apps/viewer/scripts/public-content.ts)`),
    ...r.notInFolder.map((x) => `${x} is on the public list but its folder is not there (still in the -private folder?)`),
    ...r.extendsPrivate.map((x) => `a public theme extends a private one: ${x}`),
  ];
}

/** A file of a private folder, by its path from the repository root (pure, for the test). */
export function isPrivateFile(root: string, id: string): boolean {
  const path = id.split('?')[0].replace(/^\0/, '');
  return PRIVATE_DIRS.some((d) => path.startsWith(join(root, d) + '/'));
}

/** A file from outside the repository that is neither an npm package nor one of the content folders the build was given. */
export function isOutsideFile(root: string, id: string, content: ContentDirs = contentDirs(root)): boolean {
  const path = id.split('?')[0];
  return isAbsolute(path) && !path.startsWith(join(root, '/')) && !path.includes('/node_modules/') && contentPath(content, path) === null;
}

/** The public build's guard: fails at start on any problem of the list, and at the end when a private file, or a file from
 *  outside the repository, is in a chunk. */
export function publicContent(root: string, content: ContentDirs = contentDirs(root)): Plugin {
  return {
    name: 'od-public-content',
    buildStart() {
      const problems = publicContentProblems(checkPublicContent(root, content));
      if (problems.length) this.error(`public content:\n  ${problems.join('\n  ')}`);
    },
    generateBundle(_options, bundle) {
      const found = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? Object.keys(c.modules).filter((id) => isPrivateFile(root, id) || isOutsideFile(root, id, content)).map((id) => `${relative(root, id)} (in ${c.fileName})`) : []));
      if (found.length) this.error(`public build: ${found.length} private file(s) in the bundle:\n  ${found.slice(0, 40).join('\n  ')}`);
    },
  };
}
