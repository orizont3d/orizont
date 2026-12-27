// Every published story's legend draws a line with a line, a point with a dot, an area with a square. The stories as
// the public build ships them (the public cut), the place's legends as the page gets them (pagePlace), checked by
// packages/story-scene/src/legend-kinds.mjs. Fails on a mismatch, and on a mark the story draws itself (a Three or
// custom layer, an effect) whose entry declares no kind; lists, without failing, the key items that name no layer
// and declare no kind (their geometry cannot be told from the data). Run: vite-node scripts/check-legend-kinds.mts
// (in check:public and pre-play)
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pagePlace, storyModules } from '@od/story-scene/page/place';
import { legendKindProblems } from '../../../packages/story-scene/src/legend-kinds.mjs';
import { loadContent } from '../src/core/load-content';
import { places, resolveTheme } from '../src/core/config';
import { modules as allModules } from '../src/core/modules';
import { publicStory } from './public-story-cut.ts';

type Step = { key?: { items?: unknown[] }; modules?: string[]; fx?: Record<string, unknown> };
type File = { id: string; place: string; theme?: string; modules?: string[]; steps: Step[] };

const root = resolve(import.meta.dirname, '../../..');
const listed = (JSON.parse(readFileSync(resolve(import.meta.dirname, 'published-stories.json'), 'utf8')) as { stories: Record<string, unknown> | string[] }).stories;
// the published stories, plus any story named on the command line (one not published yet)
const ids = [...new Set([...(Array.isArray(listed) ? listed : Object.keys(listed)), ...process.argv.slice(2)])];
await loadContent();

const missing: string[] = [];
const stories: { id: string; place: string; steps: Step[] }[] = [];
const pagePlaces: Record<string, { layers: Record<string, unknown[]>; legends: Record<string, unknown[]> }> = {};
for (const id of ids) {
  const src = join(root, 'stories', `${id}.json`);
  const file = existsSync(src) ? (publicStory(root, JSON.parse(readFileSync(src, 'utf8'))).story as unknown as File) : null;
  const place = file ? places[file.place] : undefined;
  if (!file || !place) { missing.push(`${id}: published, but there is no story file or place for it`); continue; }
  let theme = resolveTheme(place.defaultTheme);
  try { theme = resolveTheme(file.theme as never); } catch { /* the place's own, as the route */ }
  // each story's own modules, under its own theme (a legend's colors follow the theme)
  const page = pagePlace(place, storyModules(file as never), allModules, theme) as unknown as { layers: Record<string, unknown[]>; legends: Record<string, unknown[]> };
  const key = `${place.id}@${id}`;
  pagePlaces[key] = page;
  stories.push({ id, place: key, steps: file.steps.map((st) => ({ key: st.key, modules: st.modules ?? file.modules ?? [], fx: st.fx ?? {} })) });
}
// and every module each published place offers, under its own theme: the map a visitor opens by hand has the same legend
for (const id of new Set(Object.keys(pagePlaces).map((k) => k.split('@')[0]))) {
  const all = Object.keys(allModules);
  pagePlaces[`${id}@modules`] = pagePlace(places[id], all, allModules, resolveTheme(places[id].defaultTheme)) as never;
  stories.push({ id: `${id} modules`, place: `${id}@modules`, steps: [{ modules: all }] });
}
const { fail, report } = legendKindProblems(stories, pagePlaces);
const problems = [...missing, ...fail];
for (const r of report) console.log(`NOTE  ${r}`);
if (problems.length) {
  console.error(`FAIL  the legend draws each entry as the map does: ${problems.length} problem(s)`);
  for (const p of problems.slice(0, 60)) console.error(`      ${p}`);
  if (problems.length > 60) console.error(`      (+${problems.length - 60} more)`);
  process.exit(1);
}
console.log(`PASS  the legend draws each entry as the map does: ${ids.length} stories and the modules of their places`);
