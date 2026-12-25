// @vitest-environment happy-dom
// The story list of the public build: the count "N map stories", per story a thumbnail or map, the title, one
// sentence, one Play button with its word (44 px in the CSS); none of "unlocked", "days available", "/ 30"; the Play
// button used gets the focus back when the story is left.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolveTheme } from '../core/config';
import type { Story } from '../core/stories';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllEnvs(); vi.resetModules(); });
const st = (day: number) => ({ id: `s${day}`, day, place: 'cluj-napoca', title: { ro: `T${day}`, en: `T${day}` }, objective: { ro: `Obiectiv ${day}`, en: `One sentence ${day}` }, challenge: 'c', modules: [], steps: [{ cam: [23.6, 46.77, 12, 0, 0], duration: 5, text: { ro: 'x', en: 'x' } }] }) as unknown as Story;

let cached: typeof import('./StoryPanel') | null = null;
async function mount(pub: boolean, lang: 'en' | 'ro' = 'en', onPlay: (s: Story) => void = () => {}, again = false, days = [1, 2, 3], play: { step: number } | null = null) {
  if (!again || !cached) { vi.stubEnv('VITE_PUBLIC', pub ? '1' : ''); vi.resetModules(); cached = await import('./StoryPanel'); }
  const { StoryPanel } = cached;
  const stories = days.map(st);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(StoryPanel, { stories, allStories: stories, placeNames: {}, lang, placeName: 'Cluj-Napoca', modules: {}, theme: resolveTheme('noapte'), outline: null,
    unlocked: new Set<string>(['s1']), played: new Set<string>(), play: play as never, active: play ? stories[0] : undefined, onExplore: () => {}, onPlay, onStop: () => {}, onStep: () => {}, activeIds: [], onToggleModule: () => {} })));
  return host;
}

describe('the story list', () => {
  it('public: the rows are numbered by the campaign day, as the Video titles', async () => {
    const h = await mount(true, 'en', () => {}, false, [2, 5, 7]);
    expect([...h.querySelectorAll('.story-row b.mono')].map((b) => b.textContent)).toEqual(['02', '05', '07']);
  });
  it('private: the rows keep the campaign day', async () => {
    const h = await mount(false, 'en', () => {}, false, [2, 5, 7]);
    expect([...h.querySelectorAll('.story-row b.mono')].map((b) => b.textContent)).toEqual(['02', '05', '07']);
  });
  it('public: the story being played names no campaign day', async () => {
    const h = await mount(true, 'en', () => {}, false, [5], { step: 0 });
    expect(h.querySelector('.play-view')).not.toBeNull();
    expect(h.querySelector('.play-view')?.textContent).not.toMatch(/\bday\b|ziua|\/ ?30/i);
  });
  it('public: "3 map stories", one sentence and one Play button per story, no jargon, no extra controls', async () => {
    const h = await mount(true);
    expect(h.querySelector('.panel-heading .mono')?.textContent).toBe('3 map stories');
    expect(h.querySelectorAll('.story-play')).toHaveLength(3);
    expect(h.querySelector('li[data-story="s2"] .keywords')?.textContent).toBe('One sentence 2');
    expect(h.querySelector('li[data-story="s2"] .story-play')?.textContent?.trim()).toBe('Play');
    expect(h.textContent).not.toMatch(/unlocked|available|\/ 30|The 30 days/i);
    expect(h.querySelector('.segmented, .story-filters')).toBeNull();
  });
  it('public, Romanian: the count with the right plural', async () => {
    const h = await mount(true, 'ro');
    expect(h.querySelector('.panel-heading .mono')?.textContent).toBe('3 povești pe hartă');
  });
  it('a full build keeps its controls but also drops the jargon from the count', async () => {
    const h = await mount(false);
    expect(h.querySelector('.panel-heading .mono')?.textContent).toBe('3 map stories');
    expect(h.querySelector('.segmented')).not.toBeNull();
    expect(h.querySelectorAll('.story-play')).toHaveLength(3);
  });
  it('Play starts the story; leaving it puts the focus back on that story\'s Play button', async () => {
    const played: string[] = [];
    const h = await mount(true, 'en', (s) => played.push(s.id));
    act(() => { h.querySelector<HTMLButtonElement>('li[data-story="s2"] .story-play')!.click(); });
    expect(played).toEqual(['s2']);
    // the list unmounts while the story plays and mounts again when it is left
    act(() => root!.unmount()); host!.remove();
    const h2 = await mount(true, 'en', () => {}, true);
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
    expect(document.activeElement).toBe(h2.querySelector('li[data-story="s2"] .story-play'));
  });
  it('the Play button is 44 px high in the CSS', () => {
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/\.story-play \{[^}]*min-height: 44px; min-width: 44px/);
  });
});
