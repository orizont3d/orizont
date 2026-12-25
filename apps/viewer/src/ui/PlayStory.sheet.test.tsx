// @vitest-environment happy-dom
// The reader on a phone: a bottom sheet of two heights, a visible close, the phone's Back button leaves Play (one
// history entry while it plays), nothing changes on a wide screen. The numbers of the CSS are read from the file.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PlayStory } from './PlayStory';
import { stories } from '../core/stories';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.restoreAllMocks(); });
// the Back a previous test's unmount left for the next task runs before this test mounts its own story
beforeEach(() => new Promise<void>((r) => setTimeout(r, 0)));

// The window's width, answered for any max-width query (the reader's sheet ends under 840 px, the shell's under 1200;
// core/breakpoints.ts)
const atWidth = (w: number) => { window.matchMedia = ((q: string) => ({ matches: w <= Number(/max-width: ([\d.]+)px/.exec(q)?.[1] ?? Infinity), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as never; };
function mount(narrow: boolean | number, onExit = vi.fn()) {
  atWidth(typeof narrow === 'number' ? narrow : narrow ? 390 : 1440);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const story = stories.find((s) => s.steps.length > 2)!;
  act(() => root!.render(createElement(PlayStory, { story, lang: 'en', manifest: null, reducedMotion: true, step: 0, paused: false, onStep: () => {}, onScroll: () => {}, onTogglePlay: () => {}, onExit })));
  return { h: host, onExit };
}

describe('the reader on a phone', () => {
  it('is a sheet, compact first, with a visible close and a grip that makes it taller and shorter', () => {
    const { h, onExit } = mount(true);
    const aside = h.querySelector('aside.play-story')!;
    expect(aside.classList.contains('is-sheet')).toBe(true);
    expect(aside.classList.contains('is-compact')).toBe(true);
    const close = h.querySelector<HTMLButtonElement>('.play-close')!;
    expect(close.getAttribute('aria-label')).toBeTruthy();
    const grip = h.querySelector<HTMLButtonElement>('.play-grip')!;
    expect(grip.getAttribute('aria-expanded')).toBe('false');
    act(() => { grip.click(); });
    expect(aside.classList.contains('is-tall')).toBe(true);
    expect(h.querySelector('.play-grip')!.getAttribute('aria-expanded')).toBe('true');
    act(() => { h.querySelector<HTMLButtonElement>('.play-grip')!.click(); });
    expect(aside.classList.contains('is-compact')).toBe(true);
    act(() => { close.click(); });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('dragging the grip up makes it tall, down makes it compact', () => {
    const { h } = mount(true);
    const grip = h.querySelector<HTMLButtonElement>('.play-grip')!;
    const ev = (type: string, y: number) => { const e = new Event(type, { bubbles: true }) as Event & { clientY: number }; e.clientY = y; return e; };
    act(() => { grip.dispatchEvent(ev('pointerdown', 400)); grip.dispatchEvent(ev('pointerup', 300)); });
    expect(h.querySelector('aside')!.classList.contains('is-tall')).toBe(true);
    act(() => { grip.dispatchEvent(ev('pointerdown', 300)); grip.dispatchEvent(ev('pointerup', 400)); });
    expect(h.querySelector('aside')!.classList.contains('is-compact')).toBe(true);
  });

  it('the phone\'s Back button leaves Play and not the site: one entry pushed while it plays, popstate calls the exit', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { onExit } = mount(true);
    expect(push).toHaveBeenCalledTimes(1);
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('a pop that lands on the story\'s own entry does not leave Play (the development double mount goes back once)', () => {
    const { onExit } = mount(true);
    const id = (window.history.state as { odPlay?: string } | null)?.odPlay;
    expect(id).toBeTruthy();
    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: { odPlay: id } })); });
    expect(onExit).not.toHaveBeenCalled();
  });

  it('leaving by the close button takes the extra entry back', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      mount(true);
      act(() => root!.unmount()); root = null;
      expect(back).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(back).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('a remount of the same story right after its cleanup keeps its entry: no Back, no second entry (the double mount)', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const push = vi.spyOn(window.history, 'pushState');
    vi.useFakeTimers();
    try {
      mount(true);
      act(() => root!.unmount()); root = null;
      const { onExit } = mount(true);
      vi.runAllTimers();
      expect(back).not.toHaveBeenCalled();
      expect(push).toHaveBeenCalledTimes(1);
      expect(onExit).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it('on a wide screen: no sheet, no grip, no close', () => {
    const { h } = mount(false);
    expect(h.querySelector('aside')!.className).toBe('play-story');
    expect(h.querySelector('.play-grip, .play-close')).toBeNull();
  });

  // The browser's Back is the same way out as the corner's "Map" and Escape, on every width
  it('on a wide screen too, the browser\'s Back leaves Play: one entry pushed, popstate calls the exit', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { onExit } = mount(false);
    expect(push).toHaveBeenCalledTimes(1);
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('the reader\'s breakpoint (E3, 840 px)', () => {
  it('a sheet at 839 px; the side panel at 840 and at 1000 px (a landscape tablet), no grip, no sheet close', () => {
    expect(mount(839).h.querySelector('aside')!.classList.contains('is-sheet')).toBe(true);
    act(() => root!.unmount()); host!.remove(); root = host = null;
    for (const w of [840, 1000]) {
      const { h } = mount(w);
      expect(h.querySelector('aside')!.className).toBe('play-story');
      expect(h.querySelector('.play-grip, .play-close')).toBeNull();
      act(() => root!.unmount()); host!.remove(); root = host = null;
    }
  });
  it('the sheet\'s rules hang on the reader\'s own class, not on the shell\'s narrow one (1100 px)', () => {
    const css = readFileSync('src/index.css', 'utf8') + readFileSync('src/ui/play-corner.css', 'utf8');
    expect(css).not.toMatch(/\.is-narrow[^{]*\.play-(story|head|back|controls|toggle|card)/);
    expect(css).toMatch(/:root\[data-play-corner\] \.play-story:not\(\.is-sheet\) \{ top:/);
  });
});

describe('the sheet\'s CSS (index.css)', () => {
  const css = readFileSync('src/index.css', 'utf8');
  it('leaves the map at least 60 % in compact, 44 px controls, 16 px body, nothing under 12 px in the card', () => {
    expect(css).toMatch(/\.play-story\.is-sheet \{[^}]*height: 35dvh/);
    expect(css).toMatch(/\.play-story\.is-sheet \.play-controls \.icon-button \{ width: 44px; height: 44px; \}/);
    expect(css).toMatch(/\.play-story\.is-sheet \.play-card p \{ font-size: 16px/);
    expect(css).toMatch(/\.play-card \.step-no \{ font-size: 12px/);
    expect(css).toMatch(/\.play-hint \{[^}]*font-size: 12px/);
    expect(css).toMatch(/\.play-close \{[^}]*min-width: 44px; min-height: 44px/);
  });
});
