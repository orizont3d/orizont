// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolveTheme } from '../core/config';
import type { Story } from '../core/stories';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllEnvs(); vi.resetModules(); });
const st = (day: number) => ({ id: `s${day}`, day, place: 'manhattan', title: { ro: `Titlul lung al povestii ${day}`, en: `A long story title ${day}` }, objective: { ro: `Fraza ${day}`, en: `Sentence ${day}` }, challenge: 'c', modules: [], steps: [{ cam: [-73.98, 40.75, 12, 0, 0], duration: 51, text: { ro: 'x', en: 'x' } }] }) as unknown as Story;

async function mount(lang: 'en' | 'ro') {
  vi.stubEnv('VITE_PUBLIC', '1'); vi.resetModules();
  const { StoryPanel } = await import('./StoryPanel');
  const stories = [2, 5, 7].map(st);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(StoryPanel, { stories, allStories: stories, placeNames: {}, lang, placeName: 'Manhattan', modules: {}, theme: resolveTheme('noapte'), outline: null,
    unlocked: new Set<string>(['s2', 's5']), played: new Set<string>(['s5']), play: null, onExplore: () => {}, onPlay: () => {}, onStop: () => {}, onStep: () => {}, activeIds: [], onToggleModule: () => {} })));
  return host;
}
const css = readFileSync('src/index.css', 'utf8');
const rule = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';

describe('the story row (notes 2 and 10)', () => {
  for (const [lang, seen, played] of [['en', 'seen', 'played'], ['ro', 'văzută', 'redată']] as const) {
    it(`${lang}: the thumbnail is the Play button (round Play on it), then one text button: title, sentence, meta`, async () => {
      const h = await mount(lang);
      const rows = [...h.querySelectorAll('.story-list > li')];
      expect(rows).toHaveLength(3);
      for (const li of rows) {
        expect([...li.children].map((c) => c.className)).toEqual(['story-play', 'story-row']);
        const play = li.querySelector('.story-play')!;
        expect(play.querySelector('.thumb, .minimap')).not.toBeNull();
        expect(play.querySelector('.story-play-dot svg')).not.toBeNull();
        expect(play.getAttribute('aria-label')).toMatch(lang === 'en' ? /^Play the story: A long story title \d$/ : /^Redă povestea: Titlul lung al povestii \d$/);
        const row = li.querySelector('.story-row')!;
        expect([...row.children].map((c) => `${c.tagName.toLowerCase()}${c.className ? `.${c.className.split(' ').join('.')}` : ''}`)).toEqual(['strong', 'span.keywords', 'small.mono.story-meta']);
      }
      // the meta line: number in the list · length · seen; each part its own element, the separators apart
      const meta = (id: string) => h.querySelector(`li[data-story="${id}"] .story-meta`)!;
      const shown = (id: string) => [...meta(id).children].filter((c) => !c.classList.contains('visually-hidden')).map((c) => [...c.childNodes].filter((n) => !(n instanceof Element && n.classList.contains('visually-hidden'))).map((n) => n.textContent).join('').trim());
      expect(shown('s2')).toEqual(['02', '·', '0:51', '·', seen]);
      expect(shown('s5')).toEqual(['05', '·', '0:51', '·', played]);
      expect(shown('s7')).toEqual(['07', '·', '0:51']);
      expect(meta('s2').querySelector('.story-seen svg')).not.toBeNull();
    });
  }
  it('CSS: thumbnail 96-120 px, title and sentence clamped to 2 lines, meta parts spaced, 44 px targets, visible focus', () => {
    const thumbW = Number(/width: (\d+)px/.exec(rule('.story-list .thumb, .story-list .minimap'))?.[1]);
    expect(thumbW).toBeGreaterThanOrEqual(96); expect(thumbW).toBeLessThanOrEqual(120);
    for (const sel of ['.story-row strong', '.story-row .keywords']) {
      expect(rule(sel)).toMatch(/-webkit-line-clamp: 2/);
      expect(rule(sel)).toMatch(/overflow: hidden/);
    }
    expect(rule('.story-meta')).toMatch(/display: flex/);
    expect(rule('.story-meta')).toMatch(/gap: 0 [4-9]px/);
    expect(rule('.story-row')).toMatch(/min-height: (4[4-9]|[5-9]\d)px/);
    expect(rule('.story-play-dot')).toMatch(/border-radius: 50%/);
    expect(css).toMatch(/\.story-play:focus-visible, \.story-row:focus-visible \{[^}]*outline: 3px solid/);
  });
});
