// @vitest-environment happy-dom
// The Play steps are a sequence, not tabs: a navigation named "Story steps" with a list of buttons, the current one
// aria-current="step"; the cards are plain sections. Keyboard: Tab reaches the current dot, Enter chooses a step, the
// arrows move on (the page's own keys, unchanged).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { PlayStory } from './PlayStory';
import { stories } from '../core/stories';
import type { Lang } from '../core/types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });

function mount(lang: Lang, step: number, onStep: (i: number) => void = () => {}) {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as never;
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const story = stories.find((s) => s.steps.length > 2)!;
  act(() => root!.render(createElement(PlayStory, { story, lang, manifest: null, reducedMotion: true, step, paused: true, onStep, onScroll: () => {}, onTogglePlay: () => {}, onExit: () => {} })));
  return { h: host, story };
}

describe('Play steps are a navigation, not tabs', () => {
  it('has no tab, tablist or tabpanel role, and a nav named "Story steps" / "Pașii poveștii"', () => {
    for (const [lang, name] of [['en', 'Story steps'], ['ro', 'Pașii poveștii']] as const) {
      const { h } = mount(lang, 1);
      expect(h.querySelector('[role="tab"], [role="tablist"], [role="tabpanel"]')).toBeNull();
      const nav = h.querySelector('nav')!;
      expect(nav.getAttribute('aria-label')).toBe(name);
      act(() => root!.unmount()); host!.remove(); root = host = null;
    }
  });

  it('lists every step as a button in an ordered list; only the current one has aria-current="step"', () => {
    const { h, story } = mount('en', 1);
    const buttons = [...h.querySelectorAll<HTMLButtonElement>('nav ol > li > button')];
    expect(buttons.length).toBe(story.steps.length);
    expect(buttons.map((b) => b.getAttribute('aria-current'))).toEqual(buttons.map((_, i) => (i === 1 ? 'step' : null)));
    expect(buttons.every((b) => !b.hasAttribute('aria-selected'))).toBe(true);
    expect(buttons[1].getAttribute('aria-label')).toMatch(new RegExp(`^2 of ${story.steps.length}: `));
    // the cards: sections, the current one marked, no role of their own
    const cards = [...h.querySelectorAll('section.play-card')];
    expect(cards.every((c) => !c.hasAttribute('role'))).toBe(true);
    expect(cards.map((c) => c.getAttribute('aria-current'))).toEqual(cards.map((_, i) => (i === 1 ? 'step' : null)));
  });

  it('keyboard: the current dot is the one Tab stop; Enter (a click) chooses a step; the arrows move on', () => {
    const onStep = vi.fn();
    const { h } = mount('en', 1, onStep);
    const buttons = [...h.querySelectorAll<HTMLButtonElement>('nav ol button')];
    expect(buttons.map((b) => b.tabIndex)).toEqual(buttons.map((_, i) => (i === 1 ? 0 : -1)));
    act(() => { buttons[3].click(); });
    expect(onStep).toHaveBeenLastCalledWith(3);
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(onStep).toHaveBeenLastCalledWith(2);
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); });
    expect(onStep).toHaveBeenLastCalledWith(0);
  });

  it('axe finds no violation in the nav, the list and the cards (roles, names, aria-current)', async () => {
    const { h } = mount('en', 1);
    const r = await axe.run(h, { runOnly: { type: 'rule', values: ['aria-allowed-attr', 'aria-allowed-role', 'aria-required-children', 'aria-required-parent', 'aria-valid-attr', 'aria-valid-attr-value', 'aria-roles', 'button-name', 'list', 'listitem', 'landmark-unique', 'region'] } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});
