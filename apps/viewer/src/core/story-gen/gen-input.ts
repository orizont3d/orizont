// The generator's input put together from its parts, the same way in Node (gen-node.ts / load-node.ts, from the files on
// disk) and in the browser (gen-browser.ts, the lazy chunk of `?f=generator&gen=<seed>`). Pure: the parts come in read.
import blocklist from './blocklist.json';
import defaults from './defaults.json';
import { extractFacts, withTierOverlay, type ExtractInput, type ManifestLike, type ModuleInfo, type PlaceJsonLike, type SourcesLike, type StoryLike, type TierOverlay, type WithheldLike } from './extract';
import type { OdModule } from '../module';
import type { GenInput, GenModule, GenPlace, Layouts, Skeleton } from './generate';
import { newestExtracted } from './score';
import tierMap from './tier-map-applied.json';

export type GenDefaults = typeof defaults;
export const DEFAULTS: GenDefaults = defaults;

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
export const moduleInfosOf = (modules: Record<string, OdModule>, isPrivate: (id: string) => boolean): ModuleInfo[] => Object.values(modules)
  .map((m) => ({ id: m.id, requires: [...m.requires], appliesTo: [...m.appliesTo], question: m.question ? { en: m.question.en, ro: m.question.ro } : null, private: isPrivate(m.id) }))
  .sort(byId);
/** The modules with their titles and questions, sorted by id. */
export const genModules = (modules: Record<string, OdModule>): GenModule[] => Object.values(modules)
  .map((m) => ({ id: m.id, title: { en: m.title.en, ro: m.title.ro }, question: m.question ? { en: m.question.en, ro: m.question.ro } : null }))
  .sort(byId);
/** The modules the generator may pick in a build. The public build passes `shipped`, the module set its allow plugin
 *  keeps (scripts/public-allow.mjs requiredContent: what the published stories need), so a generated story never asks
 *  for a module the bundle left out; without it every module. In the public bundle itself the registry is already that
 *  set (the plugin cuts the content globs), so the browser needs no filter. */
export const shippedOnly = (modules: Record<string, OdModule>, shipped?: ReadonlySet<string> | null): Record<string, OdModule> =>
  shipped ? Object.fromEntries(Object.entries(modules).filter(([, m]) => shipped.has(m.id))) : modules;
/** The layout templates (tools/story-templates/layouts/<name>.json, `_story.json` the base), from their files by name. */
export function layoutsOf(files: Record<string, { story?: Record<string, unknown>; step: Record<string, unknown> }>): Layouts {
  const skeletons: Record<string, Skeleton> = {};
  for (const name of Object.keys(files).filter((n) => !n.startsWith('_')).sort()) { const k = files[name]; skeletons[name] = { ...(k.story ? { story: k.story } : {}), step: k.step }; }
  return { base: files._story.story!, skeletons };
}

/** What the repository holds for a place, already read. */
export interface GenParts {
  place: string;
  manifest: ManifestLike;
  /** The manifest file's SHA-256, hex (of its bytes as stored). */
  manifestDigest: string;
  sources: SourcesLike;
  modules: ModuleInfo[];
  genModules: GenModule[];
  stories: StoryLike[];
  placeJson: (PlaceJsonLike & Omit<GenPlace, 'id'>) | null;
  withheld: WithheldLike | null;
  rejected: string[];
  layouts: Layouts;
  freeApp?: boolean;
}

/** The extraction's input. */
export function extractInputOf(p: Omit<GenParts, 'manifestDigest' | 'genModules' | 'layouts'>, d: GenDefaults = DEFAULTS): ExtractInput {
  return {
    place: p.place, manifest: p.manifest,
    sources: d.tierMapOverlay ? withTierOverlay(p.sources, tierMap as TierOverlay) : p.sources,
    modules: p.modules, stories: p.stories, placeJson: p.placeJson, withheld: p.withheld,
    blocklist: { exact: blocklist.exact, prefix: blocklist.prefix, suffix: blocklist.suffix },
    freeApp: p.freeApp ?? d.freeAppAdmitsB,
    rejected: [...p.rejected].sort(),
    countOnTierAIsMeasured: d.countOnTierAIsMeasured,
    estimatedSentenceIsModelled: d.estimatedSentenceIsModelled,
  };
}

/** The themes a place's stories draw from: its own list in defaults.json placeThemes, each weighted 1, else the
 *  common themes and weights. */
export function themesOfPlace(place: string, d: GenDefaults = DEFAULTS): { themes: string[]; themeWeights: number[] } {
  const own = (d.placeThemes as Record<string, unknown> | undefined)?.[place];
  return Array.isArray(own) && own.length ? { themes: own as string[], themeWeights: own.map(() => 1) } : { themes: d.themes, themeWeights: d.themeWeights };
}

/** Everything generateStory needs for one place. */
export function genInputOf(p: GenParts, d: GenDefaults = DEFAULTS): GenInput {
  const ext = extractInputOf(p, d), ex = extractFacts(ext), pj = p.placeJson;
  if (!pj) throw new Error(`no place.json for ${p.place}`);
  return {
    place: { id: p.place, name: pj.name, center: pj.center, camera: pj.camera, layerCredits: pj.layerCredits, sources: pj.sources },
    facts: ex.facts, asOf: newestExtracted(ex.facts), modules: p.genModules, manifest: ext.manifest, manifestDigest: p.manifestDigest,
    layouts: p.layouts, stories: ext.stories, storyRefs: ex.storyRefs,
    ...themesOfPlace(p.place, d), heroEffect: d.heroEffect, aboutLine: d.aboutLine,
  };
}
