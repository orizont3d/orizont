// @vitest-environment happy-dom
// "Why this map?": the day's decision behind a small disclosure in the story panel, in the current language, only when
// the story has one; a real button with aria-expanded / aria-controls, the text in a named region; axe on it.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { WhyThisMap } from './WhyThisMap';
import { decisionOf, type DecisionTable } from '../core/story-decisions';
import { decisions } from 'virtual:od-story-decisions';

const table: DecisionTable = {
  'a-cluj': { day: 1, decision: { en: 'I wanted each point to come alive.', ro: 'Am vrut ca fiecare punct să prindă viață.' } },
  'b-cluj': { day: 2, decision: { en: 'I drew the contours from the river out.', ro: null } },
};
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });
const show = (storyId: string, lang: 'en' | 'ro') => {
  const el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
  act(() => root!.render(createElement('main', null, createElement(WhyThisMap, { storyId, lang, table }))));
  return el;
};

describe('"Why this map?" in the story panel', () => {
  it('a button, closed at first, that opens the day\'s decision in a named region (EN)', async () => {
    const el = show('a-cluj', 'en');
    const b = el.querySelector('button')!;
    expect(b.textContent).toContain('Why this map?');
    expect(b.getAttribute('type')).toBe('button');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    const region = el.querySelector(`#${CSS.escape(b.getAttribute('aria-controls')!)}`)!;
    expect(region).not.toBeNull();
    expect(region.hasAttribute('hidden')).toBe(true);
    expect(region.getAttribute('aria-label')).toBe('The cartographic decision of the day');
    act(() => b.click());
    expect(b.getAttribute('aria-expanded')).toBe('true');
    expect(region.hasAttribute('hidden')).toBe(false);
    expect(region.textContent).toBe('I wanted each point to come alive.');
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    act(() => b.click());
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(region.hasAttribute('hidden')).toBe(true);
  });
  it('in Romanian: the Romanian button and text', () => {
    const el = show('a-cluj', 'ro');
    expect(el.querySelector('button')!.textContent).toContain('De ce harta asta?');
    expect(el.querySelector('[role="region"]')!.getAttribute('aria-label')).toBe('Decizia cartografică a zilei');
    expect(el.querySelector('[role="region"]')!.textContent).toBe('Am vrut ca fiecare punct să prindă viață.');
  });
  it('nothing when the story has no decision, or none in the current language (null over the other language)', () => {
    expect(show('none', 'en').innerHTML).toBe('<main></main>');
    act(() => root?.unmount());
    expect(show('b-cluj', 'ro').innerHTML).toBe('<main></main>');
    expect(decisionOf('b-cluj', 'en', table)).toBe('I drew the contours from the river out.');
    expect(decisionOf('b-cluj', 'ro', table)).toBeNull();
    expect(decisionOf(undefined, 'en', table)).toBeNull();
  });
  it('the build\'s table carries only the day and the decision', () => {
    for (const v of Object.values(decisions)) { expect(Object.keys(v).sort()).toEqual(['day', 'decision']); expect(Object.keys(v.decision).sort()).toEqual(['en', 'ro']); }
  });
});
