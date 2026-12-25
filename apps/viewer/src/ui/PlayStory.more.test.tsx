// A step card keeps its title, its text, one figure or chart and its legend; the rest (the clip's short lines, its
// cards, its picture) waits under "More about this step", a closed disclosure. The private build shows every element
// as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stories, type Story } from '../core/stories';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
const noop = () => {};

async function render(pub: boolean, story: Story) {
  vi.stubEnv('VITE_PUBLIC', pub ? '1' : '');
  vi.resetModules();
  const { PlayStory } = await import('./PlayStory');
  return renderToStaticMarkup(createElement(PlayStory, { story, lang: 'en', manifest: null, reducedMotion: true, step: 0, paused: true, onStep: noop, onScroll: noop, onTogglePlay: noop, onExit: noop }));
}

// a story with a step that has more than its title and text (short lines, a card or a picture)
const rich = stories.find((s) => s.steps.some((st) => !!st.kitCard || (!!st.image && !/^[a-z-]+:/.test(st.image.src))));

describe('"More about this step"', () => {
  it.skipIf(!rich)('public: the step\'s extras wait in a closed disclosure', async () => {
    const html = await render(true, rich!);
    expect(html).toMatch(/<details class="play-more"><summary>More about this step<\/summary>/);
    expect(html).not.toMatch(/<details class="play-more" open/);
  });
  it.skipIf(!rich)('private: every element as before, no disclosure', async () => {
    const html = await render(false, rich!);
    expect(html).not.toContain('play-more');
  });
});
