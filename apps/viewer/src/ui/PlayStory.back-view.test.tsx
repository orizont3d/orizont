// @vitest-environment happy-dom
// Once the reader has moved the map by hand on a paused step, the active card offers "Back to this step's view"; a
// click sends only the camera back (goTo with the step's camera), never the step's state again, so no source, layer or
// theme is made again. The button is a 44 px target named in both languages.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { PlayStory } from './PlayStory';
import { stories } from '../core/stories';
import { byReader, useExplored } from '../app/use-explored';
import type { Lang } from '../core/types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });
const media = () => { window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as never; };
const story = stories.find((s) => s.steps.length > 2)!;

function mount(lang: Lang, step: number, onBackToStep?: () => void) {
  media();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(PlayStory, { story, lang, manifest: null, reducedMotion: true, step, paused: true, onStep: () => {}, onScroll: () => {}, onTogglePlay: () => {}, onExit: () => {}, onBackToStep })));
  return host;
}

describe('"Back to this step\'s view" on the step card (E6)', () => {
  it('is not there before the reader explores', () => {
    expect(mount('en', 1).querySelector('.play-back-view')).toBeNull();
  });
  for (const [lang, name] of [['en', 'Back to this step\'s view'], ['ro', 'Înapoi la vederea pasului']] as const) {
    it(`${lang}: one button, on the active card only, named "${name}", and a click calls back`, () => {
      const back = vi.fn();
      const h = mount(lang, 1, back);
      const buttons = h.querySelectorAll<HTMLButtonElement>('.play-back-view');
      expect(buttons.length).toBe(1);
      expect(buttons[0]!.closest('.play-card')!.classList.contains('is-active')).toBe(true);
      expect(buttons[0]!.textContent!.trim()).toBe(name);
      act(() => buttons[0]!.click());
      expect(back).toHaveBeenCalledTimes(1);
    });
  }
  it('passes axe with the button shown', async () => {
    const h = mount('en', 1, () => {});
    const r = await axe.run(h, { rules: { region: { enabled: false } } });
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  });
  it('a 44 px target at 14 px, shown on the phone\'s compact sheet too', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toMatch(/\.play-card \.play-back-view \{[^}]*min-height: 44px[^}]*font-size: 14px/);
    expect(css).toMatch(/is-compact \.play-card-inner > [^{]*:not\(\.play-back-view\) \{ display: none; \}/);
  });
});

describe('the reader\'s own moves (app/use-explored.ts)', () => {
  it('a move with a DOM event is the reader\'s; the story\'s own flights have none', () => {
    expect(byReader({ originalEvent: new Event('mousedown') })).toBe(true);
    expect(byReader({})).toBe(false);
    expect(byReader(undefined)).toBe(false);
  });
  it('turns on after a move by hand, off with a new step and after the reset', () => {
    const handlers = new Set<(e: { originalEvent?: unknown }) => void>();
    const map = { on: (_: string, f: never) => handlers.add(f), off: (_: string, f: never) => handlers.delete(f) } as never;
    let got: [boolean, () => void] = [false, () => {}];
    const Probe = ({ k }: { k: string }) => { got = useExplored(map, k, true); return null; };
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(createElement(Probe, { k: 's:1' })));
    act(() => handlers.forEach((f) => f({})));
    expect(got[0]).toBe(false);
    act(() => handlers.forEach((f) => f({ originalEvent: {} })));
    expect(got[0]).toBe(true);
    act(() => got[1]());
    expect(got[0]).toBe(false);
    act(() => handlers.forEach((f) => f({ originalEvent: {} })));
    act(() => root!.render(createElement(Probe, { k: 's:2' })));
    expect(got[0]).toBe(false);
  });
  it('the story HUD sends only the camera back: goTo with the step\'s camera, no update() of the step', () => {
    const src = readFileSync('src/app/StoryHud.tsx', 'utf8');
    const line = src.split('\n').find((l) => l.includes('const backToStep'))!;
    expect(line).toMatch(/view\.goTo\(stepCamera\(story, stepIndex\)/);
    expect(line).not.toMatch(/update\(|showStep|stepState/);
  });
});
