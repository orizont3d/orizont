// In `npm run check:public`: npx vite-node scripts/check-public-steps.mts dist-public FAIL (exit 1) when a published
// story, as the public build cuts it (public-story-cut.ts), shows a step its Video does not play and no check lists;
// when a listed check names no Story-only step or has no date; when the built files do not carry the rule (the page
// and the engine hide nothing) or carry the dev link to every step (`all-steps`). `--table`: the steps of each story
// (in Story, in the Video, the Story-only ones), for the day-by-day check.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SHOWN_RULE, SHOWN_STORY_ONLY, inVideo, shownSteps, shownStepsProblems, stepKey } from '../../../packages/story-scene/vendor/maplibre-story/layout/story-settings.js';
import { distStepsProblems, publicStories, type Step } from './check-public-steps-lib.mts';

// a step's name in a language, as stepKey gives it in English (its title, else its text's first sentence)
const nameIn = (st: Step, l: 'en' | 'ro') => { const pick = (x: unknown) => (typeof x === 'string' ? x : (x as Record<string, string> | undefined)?.[l] ?? ''); return stepKey({ title: pick(st.title), text: pick((st as { text?: unknown }).text), sub: pick((st as { sub?: unknown }).sub) }); };

{
  const stories = publicStories();
  if (process.argv.includes('--table')) {
    for (const s of stories) {
      const only = s.steps.map((st, i) => ({ st, i })).filter(({ st }) => !inVideo(st));
      console.log(`${s.id}\t${s.steps.length}\t${s.steps.filter(inVideo).length}\t${shownSteps(s.id, s.steps).length}\t${only.map(({ st, i }) => `${i + 1}: ${nameIn(st, 'en')} / ${nameIn(st, 'ro')}`).join(' | ')}`);
    }
    process.exit(0);
  }
  const dist = resolve(process.argv[2] ?? 'dist-public');
  if (!existsSync(join(dist, 'index.html'))) { console.log(`FAIL  the reader's steps: no ${dist}/index.html (build first)`); process.exit(1); }
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const texts = walk(dist).filter((f) => /\.(js|mjs|html)$/.test(f)).map((f) => ({ path: f.slice(dist.length + 1), text: readFileSync(f, 'utf8') }));
  const problems = [...shownStepsProblems(stories), ...distStepsProblems(texts)];
  const hidden = stories.reduce((a, s) => a + s.steps.length - shownSteps(s.id, s.steps).length, 0);
  const checked = Object.values(SHOWN_STORY_ONLY).reduce((a, l) => a + l.length, 0);
  if (problems.length) {
    console.log(`FAIL  the reader's steps are the Video's and the checked ones (${stories.length} stories):`);
    for (const p of problems.slice(0, 40)) console.log(`        ${p}`);
    process.exit(1);
  }
  console.log(`PASS  the reader's steps are the Video's and the checked ones: ${stories.length} stories, ${hidden} Story-only steps hidden, ${checked} checked and shown; ${texts.filter((f) => f.text.includes(SHOWN_RULE)).length} of ${texts.length} built scripts carry the rule, none the dev link`);
}
