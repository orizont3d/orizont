// SPDX-License-Identifier: Apache-2.0
// An effect that reads the place's own data draws nothing, without a word, where the place does not declare that data:
// each story's place declares the sources of the effects the story turns on.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../../..');
const json = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
type Look = { enabled?: boolean; real?: string[] };
/** The sources each effect reads, by its look. */
const NEEDS: Record<string, (look: Look) => string[]> = {
  streetTrees: (l) => ['streets', ...(l.real ?? []).map((k) => (k === 'canopy' ? 'trees-canopy' : 'trees'))],
  riverPulses: () => ['rivers'],
  furniture: () => ['furniture'],
  crossings: () => ['crossings'],
};

describe('the data of a story\'s effects', () => {
  for (const file of readdirSync(join(root, 'stories')).filter((f) => f.endsWith('.json'))) it(file, () => {
    const story = json(`stories/${file}`) as { place: string; steps: { fx?: Record<string, Look> }[] };
    const place = json(`places/${story.place}/place.json`) as { sources: Record<string, { credit?: string }>; credits: Record<string, unknown> };
    for (const [i, step] of story.steps.entries()) for (const [key, needs] of Object.entries(NEEDS)) {
      const look = step.fx?.[key];
      if (!look?.enabled) continue;
      for (const id of needs(look)) {
        expect(place.sources[id], `step ${i + 1}: fx.${key} reads "${id}"`).toBeDefined();
        const credit = place.sources[id]?.credit;
        if (credit) expect(place.credits[credit], `the credit of "${id}"`).toBeDefined();
      }
    }
  });
});
