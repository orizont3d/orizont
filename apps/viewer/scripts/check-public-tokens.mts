// check:public step: no `{layer.key}` left in any text a reader of a published story sees (scripts/
// check-public-tokens-lib.mts). Fails closed: a story without its file, a place without its manifest, a
// token. npx vite-node scripts/check-public-tokens.mts
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { storyToPage } from '@od/story-scene/format';
import { pageOverrides, pagePlace, storyModules } from '@od/story-scene/page/place';
import { shownSteps } from '../../../packages/story-scene/vendor/maplibre-story/layout/story-settings.js';
import { loadContent } from '../src/core/load-content';
import { places, resolveTheme } from '../src/core/config';
import { storyById } from '../src/core/stories';
import { modules as allModules } from '../src/core/modules';
import { stringsOf, unfilled } from './check-public-tokens-lib.mts';
import { publicStory } from './public-story-cut.ts';

const root = resolve(import.meta.dirname, '../../..');
const listed = (JSON.parse(readFileSync(resolve(import.meta.dirname, 'published-stories.json'), 'utf8')) as { stories: Record<string, unknown> | string[] }).stories;
const ids = Array.isArray(listed) ? listed : Object.keys(listed);
await loadContent();

const problems: string[] = [];
let texts = 0;
for (const id of ids) {
  // the story as the public build ships it (the public cut: tools/public-export/example.json's edits)
  const src = join(root, 'stories', `${id}.json`);
  const file = existsSync(src) ? (publicStory(root, JSON.parse(readFileSync(src, 'utf8'))).story as unknown as { id: string; place: string; theme?: string; modules?: string[]; steps: { modules?: string[] }[] }) : null;
  const known = storyById(id), place = file ? places[file.place] : undefined;
  if (!known || !file || !place) { problems.push(`${id}: published, but there is no story file, story or place for it`); continue; }
  const story = file;
  const mf = join(root, 'build/data-public/data', place.id, 'manifest.json');
  if (!existsSync(mf)) { problems.push(`${id}: no manifest for ${place.id} (${mf})`); continue; }
  const manifest = JSON.parse(readFileSync(mf, 'utf8')) as Manifest;
  const raw = storyToPage(file as never, { manifest, place, overrides: pageOverrides(place.id).steps?.[story.id] }) as unknown as { steps: Record<string, unknown>[] } & Record<string, unknown>;
  let theme = resolveTheme(place.defaultTheme);
  try { theme = resolveTheme(story.theme); } catch { /* the place's own, as the route */ }
  const layers = pagePlace(place, storyModules(story as never), allModules, theme) as unknown as { legends?: Record<string, unknown>; titles?: Record<string, unknown> };
  // the steps the reader sees (the story file's form decides which: story-settings.js)
  const keep = new Set(shownSteps(story.id, story.steps as never));
  const steps = raw.steps.filter((_, i) => keep.has(i));
  const { steps: _s, ...head } = raw;
  const all = [...stringsOf(head, 'story'), ...steps.flatMap((st, i) => stringsOf(st, `step ${i + 1}`)), ...stringsOf(layers.legends ?? {}, 'legend'), ...stringsOf(layers.titles ?? {}, 'legend title')];
  texts += all.length;
  for (const lang of ['en', 'ro'] as const) for (const t of unfilled(all, (x, l) => fillNumbers(x, manifest, l, null), lang)) problems.push(`${id} (${lang}) ${t.where}: "${t.text.slice(0, 90)}" keeps a number it cannot fill`);
}
if (problems.length) {
  console.error(`FAIL  no unfilled number in a reader's text: ${problems.length} problem(s)`);
  for (const p of problems.slice(0, 40)) console.error(`      ${p}`);
  if (problems.length > 40) console.error(`      (+${problems.length - 40} more)`);
  process.exit(1);
}
console.log(`PASS  no unfilled number in a reader's text: ${ids.length} stories, ${texts} texts, both languages`);
