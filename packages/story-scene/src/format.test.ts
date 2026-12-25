// SPDX-License-Identifier: Apache-2.0
//
// The story conversion (format.ts) against the Map Stories examples' built stories: for every published story, the
// conversion of the story file as the public build reads it (the public cut, then the working notes cleaned as the live
// build does) equals the examples' stories/<place>/<id>.story.json, the steps' `layers` aside. A difference left is
// either fixed in format.ts or named in ALLOWED with its reason; an allowed difference that no longer happens fails too,
// so the list stays true. Skipped where the examples' folder (MAP_STORIES_EXAMPLES, else beside this repository) or the
// place's data are missing.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Story } from '@opencity/viewer/core/stories';
import { cutPlace, cutStory, readCutConfig, repoContext, type PlaceLike } from '../../../apps/viewer/scripts/public-story-cut';
import { storyToPage, type PageContext } from './format';
// the page's own changes: the package's copy of the examples' tools/page-overrides.json (one file for both)
import { pageOverrides } from './page/place';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const EXAMPLES = process.env.MAP_STORIES_EXAMPLES ?? resolve(ROOT, '../../../../orizont3d/maplibre-story-examples');
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const PUBLISHED = Object.keys(json(join(ROOT, 'apps/viewer/scripts/published-stories.json')).stories as Record<string, unknown>);
const BUILT = join(EXAMPLES, 'stories');
const ready = existsSync(BUILT) && existsSync(join(ROOT, 'data/cluj-napoca/manifest.json'));

const AFTER_BUILD = 'the story changed here after the examples were built';
/** The differences kept on purpose: the story, the paths (the whole path), why. */
const ALLOWED: { story: string; paths: RegExp; why: string }[] = [
  { story: '04-clustere-cluj', paths: /^steps\[5\]\.text\.en$/, why: `${AFTER_BUILD} (US spelling, "toward")` },
  { story: '12-energia-cluj', paths: /^steps\[2\]\.title\.en$/, why: `${AFTER_BUILD} (US spelling, "toward")` },
  { story: '09-urban-rural-floresti', paths: /^title\.ro$/, why: `${AFTER_BUILD} (25 Dec: the Romanian text of day 9 with its diacritics)` },
  { story: '15-sectiune-cluj', paths: /^steps\[10\]\.text\.ro$/, why: `${AFTER_BUILD} (25 Dec: the Romanian text of day 15 with its diacritics)` },
  { story: '21-osm-cluj-v6', paths: /^x-clip\.sourcesTall\.(en|ro)$/, why: `${AFTER_BUILD} (the Chei photo's new author in the clip's sources)` },
  { story: '06-vintage-cluj', paths: /^(x-modules\[[2-5]\]|steps\[8\]\.x-modules\[[23]\]|steps\[(9|10)\])$/,
    why: 'the examples\' day 6 is the 22 Dec build of the public repository\'s source, where the story has 9 steps and the modules relief and istorie only; here the public cut keeps steps 9 and 10 (the 1:50k and 1:200k sheets, modules istorie-50k and istorie-200k)' },
  { story: '30-generic-cluj', paths: /^steps\[\d+\]\.x-effects\.drawn\.(enabled|strokesFrom|buildingsFrom|marksFrom|paper|inkColor)$/, why: `${AFTER_BUILD} (25 Dec: day 30's reading on the Video's paper)` },
  { story: '12-energia-cluj', paths: /^steps\[7\]\.x-overlay\[0\]\.end$/,
    why: 'the examples\' file was edited by hand when the line at 2.8 s left; built again, the first line lasts to the next line\'s start, 6.8 s, as here' },
];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const show = (v: unknown) => { const t = JSON.stringify(v); return t === undefined ? 'nothing' : t.length > 140 ? `${t.slice(0, 140)}...` : t; };
/** Every path where `got` (the conversion) and `want` (the built file) differ, with both values. */
function diff(got: unknown, want: unknown, path: string, out: { path: string; text: string }[] = []) {
  if (Object.is(got, want)) return out;
  const at = (k: string | number) => (typeof k === 'number' ? `${path}[${k}]` : path ? `${path}.${k}` : k);
  if (Array.isArray(got) && Array.isArray(want)) {
    for (let i = 0; i < Math.max(got.length, want.length); i++) diff(got[i], want[i], at(i), out);
  } else if (isObj(got) && isObj(want)) {
    for (const k of new Set([...Object.keys(want), ...Object.keys(got)])) diff(got[k], want[k], at(k), out);
  } else out.push({ path, text: `${path}: here ${show(got)}, the examples ${show(want)}` });
  return out;
}

/** The built files by story id, with the place folder each was built for. */
function builtFiles(): Map<string, { place: string; file: string }> {
  const out = new Map<string, { place: string; file: string }>();
  for (const place of readdirSync(BUILT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name))
    for (const f of readdirSync(join(BUILT, place))) if (f.endsWith('.story.json')) out.set(f.replace(/\.story\.json$/, ''), { place, file: join(BUILT, place, f) });
  return out;
}

/** The working notes cleaned as the live build's plugin does (its note cleaner stays in the private repository; the
 *  public one has its stories cleaned already). */
async function noteCleaner(): Promise<(s: Obj) => Obj> {
  const file = join(ROOT, 'tools/public-export/live-notes.mjs');
  if (!existsSync(file)) return (s) => s;
  const m = await import(/* @vite-ignore */ pathToFileURL(file).href);
  const strings = (v: unknown, f: (s: string) => string): unknown => (typeof v === 'string' ? f(v) : Array.isArray(v) ? v.map((x) => strings(x, f)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strings(x, f)])) : v);
  return (s) => strings(m.cleanStory(s), (x) => m.cleanLaunch(x)) as Obj;
}

describe.skipIf(!ready)('a story as the Map Stories page reads it', () => {
  it('equals the examples\' built story for every published story', async () => {
    const built = builtFiles(), clean = await noteCleaner();
    const config = readCutConfig(), repo = repoContext(ROOT);
    const places = new Map<string, PageContext['place']>(), manifests = new Map<string, PageContext['manifest']>();
    const unexplained: string[] = [], used = new Set<number>();
    for (const id of PUBLISHED.filter((x) => built.has(x))) {
      const { place, file } = built.get(id)!;
      if (!places.has(place)) places.set(place, cutPlace(json(join(ROOT, 'places', place, 'place.json')) as PlaceLike) as unknown as PageContext['place']);
      if (!manifests.has(place)) { const m = join(ROOT, 'data', place, 'manifest.json'); manifests.set(place, existsSync(m) ? json(m) : null); }
      const cut = cutStory(json(join(ROOT, 'stories', `${id}.json`)), { ...repo, edit: config.storyEdits[id] });
      expect(cut.problems, id).toEqual([]);
      const got = storyToPage(clean(cut.story) as unknown as Story, { manifest: manifests.get(place)!, place: places.get(place)!, overrides: pageOverrides(place).steps?.[id] });
      const want = json(file) as Obj;
      for (const st of want.steps as Obj[]) delete st.layers;
      for (const d of diff(got, want, '')) {
        const i = ALLOWED.findIndex((a) => a.story === id && a.paths.test(d.path));
        if (i >= 0) used.add(i); else unexplained.push(`${id} ${d.text}`);
      }
    }
    expect(PUBLISHED.filter((id) => !built.has(id)), 'published stories with no built page in the examples').toEqual([]);
    expect(unexplained, `differences not explained (${unexplained.length}):\n  ${unexplained.join('\n  ')}\n`).toEqual([]);
    const stale = ALLOWED.filter((_, i) => !used.has(i)).map((a) => `${a.story} ${a.paths}`);
    expect(stale, `allowed differences that no longer happen (remove them):\n  ${stale.join('\n  ')}\n`).toEqual([]);
  });
});
