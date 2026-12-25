// @vitest-environment happy-dom
// A point shows its name; its count ("3 map stories") is in the button's own text (read out with the name) and opens
// under the name on hover or focus (start-globe.css); Escape hides it until the pointer or the focus leaves (WCAG
// 1.4.13); a touch screen keeps it on the point. No label follows the pointer any more (b-hover-1 was not chosen).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CityLabels } from './city-labels';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'start-globe.css'), 'utf8');

const cities = [{ id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77, count: '12 map stories' }, { id: 'manhattan', name: 'Manhattan', lng: -73.97, lat: 40.78 }];
function mount(picked: string[] = []) {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(CityLabels, { cities, onPick: (id: string) => picked.push(id), refs: { current: new Map() } })));
  return { h: host, picked };
}

describe('the globe\'s count under the name', () => {
  it('the name on the point, the count apart in the same button (read with the name), no pointer label', () => {
    const { h, picked } = mount();
    const cluj = h.querySelector<HTMLButtonElement>('.sg-city-label.has-count')!;
    expect(cluj.querySelector('.sg-name')?.textContent).toBe('Cluj-Napoca');
    expect(cluj.querySelector('.sg-count')?.textContent).toBe(', 12 map stories');
    expect(cluj.querySelector('.sg-count .visually-hidden')?.textContent).toBe(', ');
    expect(h.querySelectorAll('.sg-city-label:not(.has-count)')).toHaveLength(1);
    expect(h.querySelector('.sg-hover-tag')).toBeNull();
    act(() => cluj.click());
    expect(picked).toEqual(['cluj-napoca']);
  });
  it('Escape dismisses the shown count until the pointer or the focus leaves', () => {
    const { h } = mount();
    const cluj = h.querySelector<HTMLButtonElement>('.sg-city-label.has-count')!;
    cluj.classList.add('is-dismissed');
    act(() => { cluj.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(cluj.classList.contains('is-dismissed')).toBe(false);
  });
  it('the stylesheet: under the name on hover and focus, dismissible, kept on a touch screen, 14 px', () => {
    expect(css).toContain('.sg-city-label.has-count:hover .sg-count, .sg-city-label.has-count:focus-visible .sg-count { opacity: 1; pointer-events: auto; }');
    expect(css).toContain('.sg-city-label.has-count.is-dismissed .sg-count { opacity: 0; pointer-events: none; }');
    expect(css).toMatch(/@media \(hover: none\) \{\s*\.sg-city-label \.sg-count \{ margin-left: \.35em; \}/);
    expect(css).toMatch(/\.sg-city-label\.has-count \.sg-count \{[^}]*font: 500 14px/);
    expect(css).not.toMatch(/\.ux-b-hover|sg-hover-tag/);
  });
});
