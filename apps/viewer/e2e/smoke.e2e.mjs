// The browser smoke of the public CI: the example story of the README plays on a map with no data and no network
// host (stand-in manifest and basemap style, e2e/serve.mjs and helpers.mjs). It checks that the page loads without a
// console error, that every step of the story can be reached with the Next step button, and axe at WCAG 2.2 AA
// (no serious or critical violation) on the first view and on each step.
// Run after `npm run build`, with the README's story saved as stories/<id>.json (the build bundles the stories folder).
import { test, expect } from 'playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { APP, TOUR_SEEN, axe, blocking, mapIdle, offline, say } from './helpers.mjs';

const root = new URL('../../../', import.meta.url);
const readme = readFileSync(new URL('README.md', root), 'utf8');
const story = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(readme)[1]);
const n = story.steps.length;
const pad = (i) => String(i).padStart(2, '0');
// A step's button in the steps list is named "<i> of <n>: <name>": the step's title, else the story's title. That is
// the story page's rule (packages/story-scene/src/format.ts, the same as the Map Stories examples' build), so a step
// with no title of its own, as the README's, carries the story's title after its number.
const dotName = (i) => `${i} of ${n}: ${(story.steps[i - 1].title ?? story.title).en}`;

test('the README example story plays step by step, with no console error and no serious accessibility violation', async ({ context }) => {
  expect(existsSync(new URL(`stories/${story.id}.json`, root)), `save the README example as stories/${story.id}.json, then build`).toBe(true);
  await offline(context);
  await context.addInitScript(TOUR_SEEN);
  const page = await context.newPage();
  // The harness refuses every request that leaves the machine (net::ERR_BLOCKED_BY_CLIENT): that is not an app error.
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_BLOCKED_BY_CLIENT')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`uncaught: ${e.message}`));

  await page.goto(`${APP}/?place=${story.place}&story=${story.id}&l=en`, { waitUntil: 'load' });
  // A story's link opens the story's own page (app/story-page-route.ts): its header is in the body, and #root holds only
  // the loading line, gone once the page is up. So the header is what says that the page has opened.
  await page.locator('.oc-story-header').waitFor({ timeout: 30000 });
  await mapIdle(page);
  await page.getByRole('button', { name: new RegExp(story.title.en) }).first().click();

  // The live counter of the player (the steps list repeats the same numbers).
  const counter = page.locator('.play-count');
  const violations = [];
  for (let i = 1; i <= n; i++) {
    await expect(counter).toHaveText(`${pad(i)} / ${pad(n)}`);
    // the step's own button, found by its accessible name, is the current one
    await expect(page.getByRole('button', { name: dotName(i), exact: true })).toHaveAttribute('aria-current', 'step');
    const vs = await axe(page);
    console.log(say(`step ${i} of ${n}`, vs));
    violations.push(...blocking(vs).map((v) => `step ${i}: ${v.id} ${v.targets.join(' | ')}`));
    if (i < n) await page.getByRole('button', { name: 'Next step' }).click();
  }
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();
  expect(violations, 'serious or critical accessibility violations').toEqual([]);
  expect(errors, 'console errors').toEqual([]);
});
