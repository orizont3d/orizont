// The public build carries no data of a private source, i.e. a place source marked `private: true` in
// places/<place>/place.json. Read from there, never copied:
//   - the steps of `dropSteps` leave the story (Story and Video read the same steps);
//   - fail-closed: a step that stands on a private source (its module requires one, its credits name a credit only
//     private sources carry, its `needs` names one) and is NOT in `dropSteps` fails the build, as does an edit that names
//     a step or a howToRead line the story does not have;
//   - the story's references to steps (`cuts.<format>[].step`, `cover.step`) follow the steps that stay; a reference to
//     a step that leaves, outside a list, fails the build (nothing is guessed);
//   - the private-only credits leave every credit list of the story, and the private sources and those credits leave the
//     public place.json (so no module offers them and no credit line names them);
import { existsSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { Plugin } from 'vite';
import { contentDirs, type ContentDirs } from './content-roots.ts';

export interface SourceLike { credit?: string; private?: boolean; [k: string]: unknown }
export interface PlaceLike { sources: Record<string, SourceLike>; credits?: Record<string, unknown>; [k: string]: unknown }
/** One story's edit in the story edits file (`storyEdits`). */
export interface StoryEdit { dropSteps?: number[]; howToRead?: Record<string, Record<string, string>>; [k: string]: unknown }
export interface CutContext {
  /** The place a step plays in (the step's own `place`, else the story's). */
  placeOf: (id: string) => PlaceLike | null;
  /** The sources a module requires (its `requires`), null when unknown. */
  requiresOf: (moduleId: string) => string[] | null;
  /** This story's edit (the story edits file), if any. */
  edit?: StoryEdit;
}
type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** The private sources of a place and the credits only they carry. */
export function privateOf(place: PlaceLike): { sources: Set<string>; credits: Set<string> } {
  const entries = Object.entries(place.sources ?? {});
  const sources = new Set(entries.filter(([, s]) => s?.private === true).map(([k]) => k));
  const open = new Set(entries.filter(([, s]) => s?.private !== true).map(([, s]) => s?.credit).filter((c): c is string => !!c));
  const credits = new Set([...sources].map((k) => place.sources[k]?.credit).filter((c): c is string => !!c && !open.has(c)));
  return { sources, credits };
}

/** Why a step stands on a private source (empty: it does not). */
export function privateReasons(step: Obj, story: Obj, ctx: CutContext): string[] {
  const place = ctx.placeOf(String(step.place ?? story.place ?? ''));
  if (!place) return [];
  const priv = privateOf(place);
  const mods = (Array.isArray(step.modules) ? step.modules : Array.isArray(story.modules) ? story.modules : []) as string[];
  const out: string[] = [];
  for (const m of mods) for (const r of ctx.requiresOf(m) ?? []) if (priv.sources.has(r)) out.push(`module ${m} requires ${r}`);
  for (const c of (Array.isArray(step.credits) ? step.credits : []) as string[]) if (priv.credits.has(c)) out.push(`credit ${c}`);
  for (const n of (Array.isArray(step.needs) ? step.needs : []) as string[]) if (priv.sources.has(n)) out.push(`needs ${n}`);
  return out;
}

/** The story references to step indices, remapped; a dropped one is removed from its list (or reported). */
function remap(v: Json, map: Map<number, number>, problems: string[], path: string): Json {
  if (Array.isArray(v)) {
    return v.flatMap((x, i) => {
      if (isObj(x) && typeof x.step === 'number' && !map.has(x.step)) return [];
      return [remap(x, map, problems, `${path}[${i}]`)];
    });
  }
  if (!isObj(v)) return v;
  const out: Obj = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === 'step' && typeof x === 'number') {
      if (map.has(x)) out[k] = map.get(x)!;
      else { problems.push(`${path}.step = ${x} names a step the public build leaves out`); out[k] = x; }
    } else out[k] = remap(x, map, problems, `${path}.${k}`);
  }
  return out;
}

/** The public form of a story: see the head of this file. `dropped` are the indices of the steps left out. */
export function cutStory(story: Obj, ctx: CutContext): { story: Obj; dropped: number[]; problems: string[] } {
  const steps = (Array.isArray(story.steps) ? story.steps : []) as Obj[];
  const problems: string[] = [];
  const edit = ctx.edit ?? {};
  const dropped = [...new Set(edit.dropSteps ?? [])].sort((a, b) => a - b);
  for (const i of dropped) if (!Number.isInteger(i) || i < 0 || i >= steps.length) problems.push(`storyEdits.dropSteps names step ${i}, which the story does not have`);
  steps.forEach((st, i) => {
    const why = privateReasons(st, story, ctx);
    const title = isObj(st.title) ? String((st.title as Obj).en ?? '') : '';
    if (why.length && !dropped.includes(i)) problems.push(`step ${i} (${title}) stands on a private source (${why.join(', ')}) and is not in storyEdits.dropSteps of the story edits file`);
  });
  const privCredits = new Set<string>();
  const privSources = new Set<string>();
  for (const st of [story, ...steps]) {
    const p = ctx.placeOf(String((st as Obj).place ?? story.place ?? ''));
    if (p) { const x = privateOf(p); x.credits.forEach((c) => privCredits.add(c)); x.sources.forEach((s) => privSources.add(s)); }
  }
  const htrEdit = Object.entries(edit.howToRead ?? {});
  if (!dropped.length && !htrEdit.length && !privCredits.size) return { story, dropped, problems };
  const map = new Map<number, number>();
  steps.forEach((_, i) => { if (!dropped.includes(i)) map.set(i, map.size); });
  const noCredit = (list: Json) => (Array.isArray(list) ? list.filter((c) => !(typeof c === 'string' && privCredits.has(c))) : list);
  const kept = steps.filter((_, i) => !dropped.includes(i)).map((st) => ('credits' in st ? { ...st, credits: noCredit(st.credits) } : st));
  const out: Obj = {};
  for (const [k, v] of Object.entries(story)) {
    if (k === 'steps') out[k] = kept;
    else if (k === 'credits') out[k] = noCredit(v);
    else out[k] = remap(v, map, problems, k);
  }
  if (htrEdit.length) {
    const htr = Array.isArray(out.howToRead) ? [...(out.howToRead as Json[])] : null;
    for (const [k, line] of htrEdit) {
      const i = Number(k);
      if (!htr || !Number.isInteger(i) || i < 0 || i >= htr.length) { problems.push(`storyEdits.howToRead names line ${k}, which the story does not have`); continue; }
      htr[i] = line;
    }
    if (htr) out.howToRead = htr;
  }
  const text = JSON.stringify(out);
  for (const src of privSources) if (text.includes(`{${src}.`) || text.includes(`~{${src}.`)) problems.push(`a figure of the private source ${src} is still in the story's texts`);
  return { story: out, dropped, problems };
}

/** The public form of a credit: a credit's `public` object replaces its fields in the public build (the credit of
 *  the Chei photos once the NC ones are out); `_why` stays home. */
const publicCredit = (c: unknown): unknown => {
  if (!isObj(c) || !isObj(c.public)) return c;
  const { public: pub, ...rest } = c;
  const { _why, ...fields } = pub as Obj;
  return { ...rest, ...fields };
};

/** The public form of a place: its private sources and the credits only they carry left out, each credit in its public
 *  form. */
export function cutPlace(place: PlaceLike): PlaceLike {
  const priv = privateOf(place);
  const hasPublic = Object.values(place.credits ?? {}).some((c) => isObj(c) && isObj(c.public));
  if (!priv.sources.size && !hasPublic) return place;
  const sources = Object.fromEntries(Object.entries(place.sources).filter(([k]) => !priv.sources.has(k)));
  const credits = place.credits ? Object.fromEntries(Object.entries(place.credits).filter(([k]) => !priv.credits.has(k)).map(([k, c]) => [k, publicCredit(c)])) : place.credits;
  return { ...place, sources, ...(credits ? { credits } : {}) };
}

/** The sources a module requires, read from its `requires: [...]` (literal ids only; null when not written so). */
export function requiresFromCode(code: string): string[] | null {
  const m = /\brequires:\s*\[([^\]]*)\]/.exec(code);
  if (!m) return null;
  return [...m[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((x) => x[1] ?? x[2]);
}

export interface CutConfig { storyEdits: Record<string, StoryEdit> }
/** The story edits: a file `{ "storyEdits": { "<story id>": { "dropSteps": [...], "howToRead": {...} } } }`, given by the
 *  build (`storyEdits` of createViewerConfig) or by STORY_EDITS for the checks run after it. None given: the stories are
 *  taken as written. A file that is named and is not there stops the build. */
export const readCutConfig = (file = process.env.STORY_EDITS): CutConfig => (!file ? { storyEdits: {} } : { storyEdits: (JSON.parse(readFileSync(file, 'utf8')) as { storyEdits?: Record<string, StoryEdit> }).storyEdits ?? {} });

/** The context of the repository at `root` (its content folders in `dirs`). */
export function repoContext(root: string, dirs: ContentDirs = contentDirs(root)): { placeOf: (id: string) => PlaceLike | null; requiresOf: (id: string) => string[] | null } {
  const places = new Map<string, PlaceLike | null>();
  const reqs = new Map<string, string[] | null>();
  return {
    placeOf: (id) => {
      if (!places.has(id)) { const f = join(dirs.places, id, 'place.json'); places.set(id, existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as PlaceLike) : null); }
      return places.get(id)!;
    },
    requiresOf: (id) => {
      if (!reqs.has(id)) {
        const f = ['modules'].map((d) => join(root, d, id, 'index.ts')).find((x) => existsSync(x));
        reqs.set(id, f ? requiresFromCode(readFileSync(f, 'utf8')) : null);
      }
      return reqs.get(id)!;
    },
  };
}

/** The public form of one story of the repository (the test, the public data list). */
export function publicStory(root: string, story: Obj, config: CutConfig = readCutConfig(), dirs: ContentDirs = contentDirs(root)): { story: Obj; dropped: number[]; problems: string[] } {
  const ctx = repoContext(root, dirs);
  return cutStory(story, { ...ctx, edit: config.storyEdits[String(story.id)] });
}

const STORY = /^[^/]+\.json$/;
const PLACE = /^[^/]+\/place\.json$/;

/** The public build's plugin (vite.config.ts, with VITE_PUBLIC=1 only). */
export function publicStoryCut(root: string, dirs: ContentDirs = contentDirs(root), edits?: string): Plugin {
  const config = readCutConfig(edits);
  const within = (dir: string, path: string) => (path.startsWith(dir + sep) ? path.slice(dir.length + 1) : '');
  return {
    name: 'od-public-story-cut',
    enforce: 'pre',
    buildStart() {
      for (const id of Object.keys(config.storyEdits)) if (!existsSync(join(dirs.stories, `${id}.json`))) this.error(`public story cut: the story edits file names ${id}, which is not in stories/`);
    },
    transform(code, id) {
      const path = id.split('?')[0];
      if (PLACE.test(within(dirs.places, path))) return { code: JSON.stringify(cutPlace(JSON.parse(code) as PlaceLike)), map: null };
      if (!STORY.test(within(dirs.stories, path))) return null;
      const story = JSON.parse(code) as Obj;
      const r = publicStory(root, story, config, dirs);
      if (r.problems.length) this.error(`public story cut, ${String(story.id)}:\n  ${r.problems.join('\n  ')}`);
      return r.story === story ? null : { code: JSON.stringify(r.story), map: null };
    },
  };
}
