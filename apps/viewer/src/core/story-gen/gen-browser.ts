// P5 of the story generator: the lazy chunk of `?f=generator&gen=<seed>` (core/generator-flag.ts, app/use-gen-story.ts).
// The generator's input from what the app already has (the modules, the places, the stories loaded by loadContent), the
// place's manifest as served, and the generator's own files; then the story, built in memory. Nothing is written. The
// same assembly as the CLI (gen-input.ts), so a seed gives the CLI's story when the inputs are the same files.
import { dataUrl } from '@orizont3d/data/data';
import sourcesFile from '../../../../../schemas/sources.json';
import rejectedFile from '../../../../../stories/decisions/rejected-keys.json';
import { moduleFiles, placeFiles } from '../content';
import { modules } from '../modules';
import { stories } from '../stories';
import type { ManifestLike, SourcesLike, StoryLike, WithheldLike } from './extract';
import { generateStory, type GenResult } from './generate';
import { rewriteStory, type Published } from './rewrite';
import { DEFAULTS, genInputOf, genModules, layoutsOf, moduleInfosOf, shippedOnly, type GenParts } from './gen-input';
import publicModulesFile from './public-modules.json';

const withheldFiles = import.meta.glob<WithheldLike>('../../../../../places/*/withheld.json', { eager: true, import: 'default' });
const layoutFiles = import.meta.glob<{ story?: Record<string, unknown>; step: Record<string, unknown> }>('../../../../../tools/story-templates/layouts/*.json', { eager: true, import: 'default' });
const byName = (files: Record<string, unknown>, re: RegExp) => Object.fromEntries(Object.entries(files).flatMap(([k, v]) => { const m = re.exec(k); return m ? [[m[1], v]] : []; }));

// In the public bundle `modules` holds only the shipped modules (scripts/public-allow-plugin.ts cuts the content
// globs), so the generator there already picks only those; gen-node.ts publicModuleIds is the same set for the CLI.
/** The public modules' ids (modules/<id>/index.ts); any other loaded module is a private one. */
const publicModules = new Set(Object.keys(byName(moduleFiles, /\/modules\/([^/]+)\/index\.ts$/)));

export const PUBLIC_MODULE_IDS: ReadonlySet<string> = new Set(publicModulesFile.modules);

/** How the generator picks its modules: `pub`, only the public modules (PUBLIC_MODULE_IDS); else every loaded module. */
/** pub: only the public modules (genpub=1); theme: the story's theme instead of the drawn one. */
export interface GenOpts { pub?: boolean; theme?: string }

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The place's manifest as served (data/<place>/manifest.json): its text, for the digest of its bytes. */
export type ReadText = (path: string) => Promise<string>;
const fetchText: ReadText = async (path) => { const r = await fetch(dataUrl(path)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };

/** The stories the generator reads its approved sentences from: the written stories of the app (not the visitor's). */
const writtenStories = (): StoryLike[] => (stories as unknown as StoryLike[]).filter((s) => !s.id.startsWith('mine-'));
/** The stories the generator reads its approved sentences from, as the CLI reads them (load-node.ts readStories): the
 *  files stories/*.json as written, in file order, not the app's prepared copies (prepareStory adds the entries, the
 *  pace and the scales, and the app's order is another one). With the app's copies some seeds told another story than
 *  the CLI's (Manhattan seed 4 with the public modules: another approved sentence). */
const storyFileGlob = import.meta.glob<StoryLike>('../../../../../stories/*.json', { eager: true, import: 'default' });
export const storiesAsWritten = (): StoryLike[] => Object.keys(storyFileGlob).sort().map((k) => storyFileGlob[k])
  .filter((s) => !!s && typeof s.id === 'string' && typeof s.place === 'string' && Array.isArray(s.steps));

export async function genPartsOf(place: string, read: ReadText = fetchText, storyList: StoryLike[] = storiesAsWritten(), opts: GenOpts = {}): Promise<GenParts> {
  const usable = shippedOnly(modules, opts.pub ? PUBLIC_MODULE_IDS : null);
  const text = await read(`data/${place}/manifest.json`);
  const digest = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const places = byName(placeFiles, /\/places\/([^/]+)\/place\.json$/) as Record<string, GenParts['placeJson']>;
  return {
    place, manifest: JSON.parse(text) as ManifestLike, manifestDigest: digest, sources: sourcesFile as unknown as SourcesLike,
    modules: moduleInfosOf(usable, (id) => !publicModules.has(id)), genModules: genModules(usable), stories: storyList,
    placeJson: places[place] ?? null,
    withheld: (byName(withheldFiles, /\/places\/([^/]+)\/withheld\.json$/)[place] as WithheldLike | undefined) ?? null,
    rejected: [...((rejectedFile as { places?: Record<string, string[]> }).places?.[place] ?? [])],
    layouts: layoutsOf(byName(layoutFiles, /\/layouts\/([^/]+)\.json$/) as Parameters<typeof layoutsOf>[0]),
  };
}

/** The story of a seed, in memory, under an id the app keeps for stories made in the browser (`mine-`). */
export async function generatedStory(place: string, seed: number, read?: ReadText, opts: GenOpts = {}): Promise<{ story: Record<string, unknown> & { id: string }; result: GenResult }> {
  const input = genInputOf(await genPartsOf(place, read, undefined, opts), DEFAULTS);
  const result = generateStory(opts.theme ? { ...input, theme: opts.theme } : input, seed);
  return { story: { ...result.story, id: `mine-gen-${place}-${seed}` }, result };
}

/** The rewrite pilot (`?f=generator&gen=<seed>&rescriere=<published id>`): the published story told again by the engine,
 *  in memory, under a `mine-` id like every story made in the browser. Nothing is written. */
export async function rewrittenStory(storyId: string, seed: number, read?: ReadText): Promise<{ story: Record<string, unknown> & { id: string }; result: GenResult }> {
  const pub = writtenStories().find((s) => s.id === storyId) as unknown as Published | undefined;
  if (!pub) throw new Error(`no story ${storyId}`);
  const result = rewriteStory(genInputOf(await genPartsOf(pub.place, read), DEFAULTS), pub, seed);
  return { story: { ...result.story, id: `mine-${String(result.story.id)}` }, result };
}
