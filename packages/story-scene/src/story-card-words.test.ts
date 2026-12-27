// SPDX-License-Identifier: Apache-2.0
// What a step's card says: its title once. The lines under the title and the text do not begin with it again, and the
// Video of a published story is timed by its short lines.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { totalSeconds } from '@orizont3d/viewer/core/video-timeline/step-at';
import { prepareStory } from '@orizont3d/viewer/core/content';
import { readableStory } from '@orizont3d/viewer/core/reading';
import type { Story } from '@orizont3d/viewer/core/stories';
import { storyToPage } from './format';

const root = join(import.meta.dirname, '../../..');
const json = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const plain = (s: string) => s.toLowerCase().replace(/^(?:an?|the)\s+/, '');

describe('the words of a step\'s card', () => {
  for (const file of readdirSync(join(root, 'stories')).filter((f) => f.endsWith('.json'))) it(file, () => {
    const story = prepareStory(json(`stories/${file}`)) as unknown as Story;
    const place = json(`places/${story.place}/place.json`);
    const page = storyToPage(story, { manifest: null, place }) as unknown as { steps: { title: Record<string, string>; text: Record<string, string>; 'x-overlay'?: { kind: string; text: Record<string, string> }[] }[] };
    for (const [i, st] of page.steps.entries()) for (const lang of ['en', 'ro']) {
      const title = plain(st.title?.[lang] ?? '');
      if (!title) continue;
      const lines = [st.text?.[lang], ...(st['x-overlay'] ?? []).filter((z) => z.kind !== 'source').map((z) => z.text[lang])].filter(Boolean) as string[];
      for (const l of lines) expect(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:.,·-]\\s+\\S`).test(plain(l)), `step ${i + 1} ${lang}: "${l}"`).toBe(false);
    }
    // the reading time of the long texts does not stretch the Video
    expect(readableStory(story)).toBe(story);
    expect(totalSeconds(story)).toBeLessThan(120);
  });
});
