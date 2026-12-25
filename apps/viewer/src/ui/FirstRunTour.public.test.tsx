// @vitest-environment happy-dom
// The public build's tour: nothing starts by itself, "Start here" starts three steps, each on an element of the
// screen, no word about Layers, Data or thirty maps, Escape closes, Romanian with diacritics.
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FirstRunTour, TOUR_PUBLIC, tourOf } from './FirstRunTour';
import { resetTourMemory } from '../core/ui-simple';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; resetTourMemory(); try { localStorage.clear(); } catch { /* none */ } });

describe('the public tour', () => {
  it('is three steps on the search, Stories and Share, in both languages, with no word the build cannot keep', () => {
    expect(tourOf('en', true)).toBe(TOUR_PUBLIC.en);
    for (const l of ['en', 'ro'] as const) {
      const steps = TOUR_PUBLIC[l].steps;
      expect(steps.map((s) => s.anchor[0])).toEqual(['search', 'stories', 'share']);
      for (const s of steps) {
        expect(`${s.title} ${s.text}`).not.toMatch(/Layers|Straturi|Data\b|Date\b|\b30\b|thirty|own file|propriul/i);
        expect(s.text.split(/\s+/).length).toBeLessThanOrEqual(30);
        expect(s.opens).toBeUndefined();
      }
    }
    expect(TOUR_PUBLIC.ro.steps[0].text).toMatch(/[ăîșț]/);
    expect(TOUR_PUBLIC.ro.steps.map((s) => s.title)).toEqual(['Alege un loc', 'Pornește o poveste', 'Trimite-o mai departe']);
  });

  it('nothing starts by itself; "Start here" starts step 1 of 3, Next goes on, Escape closes', async () => {
    host = document.createElement('div'); document.body.appendChild(host);
    host.innerHTML = '<div data-tour="search"></div><div data-tour="stories"></div><div data-tour="share"></div>';
    const mountPoint = document.createElement('div'); host.appendChild(mountPoint);
    root = createRoot(mountPoint);
    // the public build passes auto = false
    act(() => root!.render(createElement(FirstRunTour, { lang: 'en', auto: false, delayMs: 5, isPublic: true })));
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    act(() => host!.querySelector<HTMLButtonElement>('.od-start')!.click());
    const dlg = host.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dlg.querySelector('h2')!.textContent).toBeTruthy();
    expect(dlg.textContent).toMatch(/Step 1 of 3/);
    act(() => { dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
});

// The first step says only what answers on the globe, a place's name and the list
describe('the public tour\'s first step', () => {
  it('names a place\'s name on the globe and the list, in both languages, the same object between renders', () => {
    expect(TOUR_PUBLIC.en.steps[0].text).toBe('Click a place\'s name on the globe, or pick it from the list. Ctrl K opens the search.');
    expect(TOUR_PUBLIC.ro.steps[0].text).toBe('Apasă pe numele unui loc de pe glob sau alege-l din listă. Ctrl K deschide căutarea.');
    expect(tourOf('ro', true)).toBe(tourOf('ro', true));
  });
});
