// Fills the places, the modules, the themes, the presets and the stories from the content chunk (core/content.ts). Awaited once before the app
// renders (main.tsx) and before the tests run (src/test-setup.ts); everything else reads the filled, synchronous
// containers in config.ts and stories.ts as before.
import { fillPlaces, fillThemes, places } from './config';
import { gateStory } from './licence-gate';
import { fillStories } from './stories';
import { fillContracts, fillModules } from './modules';
import { privateModule } from './private-slots';

let done: Promise<void> | null = null;

export function loadContent(): Promise<void> {
  if (!done) done = Promise.all([import('./content'), privateContent()]).then(([c, p]) => {
    fillThemes(inFolderOrder(c.themeFiles, p?.privateThemeFiles), inFolderOrder(c.presetFiles, p?.privatePresetFiles)); fillPlaces(c.placeFiles);
    fillModules(inFolderOrder(c.moduleFiles, p?.privateModuleFiles)); fillContracts({ ...c.contractFiles, ...p?.privateContractFiles }); fillStories(gated({ ...c.storyFiles, ...privateStories(p, c.prepareStory) }));
  });
  return done;
}

const privateContent = () => privateModule('privateContent');

/** The private story templates, only with `?f=sabloane` and never in the public build. */
function privateStories<S>(p: { privateStoryFiles: Record<string, S> } | null, prepare: (s: S) => S): Record<string, S> {
  if (import.meta.env.VITE_PUBLIC === '1' || !p || typeof location === 'undefined' || !templatesFlag(location.search)) return {};
  return Object.fromEntries(Object.entries(p.privateStoryFiles).map(([k, s]) => [k, prepare(s)]));
}

/** `?f=sabloane` (also inside a list, `?f=a,sabloane`). */
export const templatesFlag = (search: string): boolean => new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes('sabloane');

/** Public and added files as one table, in the order one folder would give (by the path inside the folder of modules or
 *  themes, wherever that folder is and whatever follows its name), so
 *  the lists the app shows (themes, layers) keep the order they had when everything was in one folder. */
export function inFolderOrder<T>(pub: Record<string, T>, priv?: Record<string, T> | null): Record<string, T> {
  if (!priv) return pub;
  const key = (k: string) => k.replace(/^.*\/(modules|themes)[^/]*\//, '/$1/');
  return Object.fromEntries(Object.entries({ ...pub, ...priv }).sort(([a], [b]) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)));
}

/** The stories with their steps on an unconfirmed licence played as their fallback (core/licence-gate.ts), unless the
 *  link asks to preview them (`licence=preview`). */
export const licencePreview = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('licence') === 'preview';
function gated<S extends import('./stories').Story>(files: Record<string, S>): Record<string, S> {
  const preview = licencePreview();
  return Object.fromEntries(Object.entries(files).map(([k, s]) => [k, gateStory(s, places[s.place], preview) as S]));
}
