// @vitest-environment happy-dom
// Back from a story's page opened by a direct link (no history), "← Stories" leads to the app at the story's place
// with its Stories list open and the story's row focused; from the list too; English and Romanian. The link's
// `from-story` is read once and leaves the address (core/from-story.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resolveTheme } from '../core/config';
import type { Story } from '../core/stories';
import { storyPageBack } from '../app/story-page-route';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllEnvs(); vi.resetModules(); });
const st = (day: number) => ({ id: `${String(day).padStart(2, '0')}-zi-cluj`, day, place: 'cluj-napoca', title: { ro: `Ziua ${day}`, en: `Day ${day}` }, objective: { ro: `Obiectiv ${day}`, en: `One sentence ${day}` }, challenge: 'c', modules: [], steps: [{ cam: [23.6, 46.77, 12, 0, 0], duration: 5, text: { ro: 'x', en: 'x' } }] }) as unknown as Story;

/** The app as it loads the back link: the link read (main.tsx), the panels from it, the list mounted if open. */
async function backTo(link: string, lang: 'en' | 'ro') {
  vi.stubEnv('VITE_PUBLIC', '1'); vi.resetModules();
  const replaced: string[] = [];
  const fromStory = await import('../core/from-story');
  const id = fromStory.readFromStory({ search: link, pathname: '/', hash: '' }, { state: null, replaceState: (_s: unknown, _t: string, u?: string | URL | null) => { replaced.push(String(u)); } });
  const { initialPanels } = await import('../core/ui-simple');
  const panels = initialPanels(link, null);
  const { StoryPanel } = await import('./StoryPanel');
  const stories = [1, 2, 3, 5, 18, 19].map(st);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  if (panels.left === 'stories') act(() => root!.render(createElement(StoryPanel, { stories, allStories: stories, placeNames: {}, lang, placeName: 'Cluj-Napoca', modules: {}, theme: resolveTheme('noapte'), outline: null,
    unlocked: new Set<string>(), played: new Set<string>(), play: null, active: undefined, onExplore: () => {}, onPlay: () => {}, onStop: () => {}, onStep: () => {}, activeIds: [], onToggleModule: () => {} } as never)));
  await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => r())); });
  return { id, panels, replaced, pending: fromStory.pendingFromStory() };
}

describe('back from a story to the open Stories list', () => {
  for (const lang of ['en', 'ro'] as const) {
    it(`${lang}: a story opened by a direct link: back opens the list, the story's row focused, the link clean`, async () => {
      const link = storyPageBack(`?story=18-zi-cluj&l=${lang}`, 'cluj-napoca', '18-zi-cluj');
      const r = await backTo(link, lang);
      expect(r.id).toBe('18-zi-cluj');
      expect(r.panels.left).toBe('stories');
      const focused = document.activeElement as HTMLElement | null;
      expect(focused?.dataset.row).toBe('18-zi-cluj');
      expect(focused?.textContent).toContain(lang === 'ro' ? 'Ziua 18' : 'Day 18');
      // read once: out of the address at once, and the next opening of the list leaves the focus alone
      expect(r.replaced).toEqual([`/?place=cluj-napoca&open=stories&l=${lang}`]);
      expect(r.pending).toBeNull();
    });
  }
  it('from the list (the story opened from its row): the same way back, the same open list', async () => {
    const link = storyPageBack('?story=05-zi-cluj&place=cluj-napoca&l=en', 'cluj-napoca', '05-zi-cluj');
    expect(link).toBe('?place=cluj-napoca&open=stories&from-story=05-zi-cluj&l=en');
    const r = await backTo(link, 'en');
    expect((document.activeElement as HTMLElement | null)?.dataset.row).toBe('05-zi-cluj');
    expect(r.panels.left).toBe('stories');
  });
  it('a link without from-story opens the list as before, the focus left where it is', async () => {
    const r = await backTo('?place=cluj-napoca&open=stories&l=en', 'en');
    expect(r.id).toBeNull();
    expect(r.replaced).toEqual([]);
    expect((document.activeElement as HTMLElement | null)?.dataset.row).toBeUndefined();
  });
});
