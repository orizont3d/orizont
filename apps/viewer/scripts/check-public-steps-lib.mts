// The parts of check-public-steps.mts (the gate of the reader's steps) its test reads.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { publicStory } from './public-story-cut.ts';
import { ALL_STEPS } from '../src/core/all-steps.ts';
import { SHOWN_RULE } from '../../../packages/story-scene/vendor/maplibre-story/layout/story-settings.js';

export type Step = { title?: { en?: string; ro?: string } | string; text?: unknown; sub?: unknown; clip?: boolean };
export type Story = { id: string; steps: Step[] };

/** Why the built files fail the rule: they must carry SHOWN_RULE (the page and the engine read it) and never the
 *  dev link's name. `texts`: the built scripts and pages, by path. */
export function distStepsProblems(texts: { path: string; text: string }[]): string[] {
  const out: string[] = [];
  if (!texts.some((f) => f.text.includes(SHOWN_RULE))) out.push(`no built file carries ${SHOWN_RULE}: the page and the scene engine would show every step`);
  for (const f of texts) if (f.text.includes(ALL_STEPS)) out.push(`${f.path} carries "${ALL_STEPS}", the dev link to every step`);
  return out;
}

const root = resolve(import.meta.dirname, '../../..');
/** The published stories as the public build has them (the public cut applied). */
export function publicStories(): Story[] {
  const listed = (JSON.parse(readFileSync(resolve(import.meta.dirname, 'published-stories.json'), 'utf8')) as { stories: Record<string, unknown> | string[] }).stories;
  const ids = Array.isArray(listed) ? listed : Object.keys(listed);
  return ids.map((id) => {
    const file = join(root, 'stories', `${id}.json`);
    if (!existsSync(file)) throw new Error(`${id}: published, no stories/${id}.json`);
    return publicStory(root, JSON.parse(readFileSync(file, 'utf8'))).story as unknown as Story;
  });
}

