// Story and Video from one story file: every published story, as the public build ships it, through
// packages/story-scene/src/story-parity.mjs. Fails (exit 1) on a field no renderer reads, an unlisted panel the
// reading leaves out, a renderer that no longer names its field, an exception outside the approved list, a mode a
// field may not declare, a new per-story branch in a renderer. The gaps (a Video element the reading does not draw)
// are listed; with the registry's mode "block", or --strict, they fail too. vite-node scripts/check-story-parity.mts
// [--strict] [--branches] [--baseline] --branches: list every per-story line of the renderers; --baseline: print the
// counts to keep in story-parity.json
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { storyParity } from '../../../packages/story-scene/src/story-parity.mjs';
import { CLIP_PANELS, FX_PANELS, STEP_PANELS } from '../../../packages/story-scene/src/scene/story-overlay';
import { publicStory } from './public-story-cut.ts';

const root = resolve(import.meta.dirname, '../../..');
const argv = process.argv.slice(2);
const pkg = join(root, 'packages/story-scene/src');
const registry = JSON.parse(readFileSync(join(pkg, 'story-parity.json'), 'utf8')) as { mode?: string; videoOnly: Record<string, unknown>; branchBaseline?: Record<string, number> };
const approved = JSON.parse(readFileSync(join(pkg, 'parity-exceptions.json'), 'utf8'));
if (argv.includes('--strict')) registry.mode = 'block';

// every renderer's source (no tests): a field is read when one of them names it; the modules' folders this checkout holds
const MODULE_DIRS = readdirSync(root).filter((d) => /^modules\b/.test(d));
const SOURCE_DIRS = ['apps/viewer/src', 'packages/story-scene/src', 'packages/story-scene/vendor/maplibre-story/layout', 'packages/core/src', 'packages/data/src', ...MODULE_DIRS, 'engines'];
const sources: Record<string, string> = {};
const walk = (d: string) => {
  if (!existsSync(d)) return;
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (f === 'node_modules' || f.startsWith('.')) continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs)$/.test(f) && !/\.(test|spec)\.[jt]sx?$|\.d\.ts$/.test(f)) sources[relative(root, p)] = readFileSync(p, 'utf8');
  }
};
for (const d of SOURCE_DIRS) walk(join(root, d));
// the clip-making scripts' fields (registry.tooling): read, not drawn
for (const f of Object.values((registry as { tooling?: Record<string, string> }).tooling ?? {})) if (existsSync(join(root, f))) sources[f] = readFileSync(join(root, f), 'utf8');
// the files that draw a story in either mode: scanned for per-story branches
const RENDERERS = Object.keys(sources).filter((f) => !/\.fixture\.ts$/.test(f) && /^apps\/viewer\/src\/ui\/(clip-overlay\/|clip-[\w-]+\.ts|ClipPreview\.tsx|step-legend-draw\.ts|series-cards[\w-]*\.ts|bistro-style\.ts)|^apps\/viewer\/src\/core\/(video-timeline\/|clip-shows\.ts|chapter-kicker\.ts|series-cards\.ts)|^apps\/viewer\/src\/app\/use-step-map-fx\.ts|^packages\/story-scene\/src\/(scene|page)\/|^packages\/story-scene\/vendor\/maplibre-story\/layout\/.*\.js$/.test(f)).sort();

const listed = (JSON.parse(readFileSync(resolve(import.meta.dirname, 'published-stories.json'), 'utf8')) as { stories: Record<string, unknown> | string[] }).stories;
const ids = Array.isArray(listed) ? listed : Object.keys(listed);
const missing: string[] = [];
const stories = ids.flatMap((id) => {
  const src = join(root, 'stories', `${id}.json`);
  if (!existsSync(src)) { missing.push(`${id}: published, but there is no story file`); return []; }
  return [{ id, file: publicStory(root, JSON.parse(readFileSync(src, 'utf8'))).story as unknown }];
});

const r = storyParity({ stories, registry, approved, sources, panels: { step: [...STEP_PANELS], fx: [...FX_PANELS], clip: [...CLIP_PANELS] }, renderers: RENDERERS, baseline: registry.branchBaseline ?? {} });
if (argv.includes('--baseline')) {
  const counts: Record<string, number> = {};
  for (const b of r.branches) { const f = b.slice(0, b.indexOf(':')); counts[f] = (counts[f] ?? 0) + 1; }
  console.log(JSON.stringify(counts, null, 1));
  process.exit(0);
}
if (argv.includes('--branches')) for (const b of r.branches) console.log(`BRANCH  ${b}`);
// the gaps, by field: its size, what is missing, the stories that use it
const byField = new Map<string, { size: string; what: string; stories: Set<string> }>();
for (const g of r.gaps) { const e = byField.get(g.field) ?? { size: g.size, what: g.what, stories: new Set() }; e.stories.add(g.story); byField.set(g.field, e); }
for (const [f, e] of [...byField].sort()) console.log(`GAP   ${e.size}  ${f}: ${e.what} (${[...e.stories].join(', ')})`);
const problems = [...missing, ...r.fail];
const mode = registry.mode === 'block' ? 'block' : 'report';
if (problems.length) {
  console.error(`FAIL  Story and Video from one story file: ${problems.length} problem(s)`);
  for (const p of problems.slice(0, 60)) console.error(`      ${p}`);
  if (problems.length > 60) console.error(`      (+${problems.length - 60} more)`);
  process.exit(1);
}
console.log(`PASS  Story and Video from one story file: ${stories.length} stories; ${byField.size} Video elements the reading does not draw yet (mode ${mode}: listed above), ${r.branches.length} per-story lines in ${RENDERERS.length} renderers (no new one)`);
