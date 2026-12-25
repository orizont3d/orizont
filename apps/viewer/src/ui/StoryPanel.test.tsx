// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StoryPanel } from './StoryPanel';
import { resolveTheme } from '../core/config';
import { LAST_STORY_KEY } from '../core/last-story';
import type { Story } from '../core/stories';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const st = (day: number) => ({ id: `s${day}`, day, place: 'cluj-napoca', title: { ro: `T${day}`, en: `T${day}` }, challenge: 'c', modules: [], steps: [{ cam: { lng: 23.6, lat: 46.77, zoom: 12, bearing: 0, pitch: 0 }, caption: { ro: 'x', en: 'x' } }] }) as unknown as Story;
const stories = [1, 2, 3, 4].map(st);
let root: Root | null = null, host: HTMLElement | null = null;
const opened: string[] = [];
function mount() {
  host = document.createElement('div'); document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<StoryPanel stories={stories} allStories={stories} placeNames={{}} lang="en" placeName="Cluj-Napoca" modules={{}} theme={resolveTheme('noapte')} outline={null}
    unlocked={new Set()} played={new Set()} play={null} onExplore={(s) => opened.push(s.id)} onPlay={() => {}} onStop={() => {}} onStep={() => {}} activeIds={[]} onToggleModule={() => {}} />));
  return host;
}
beforeEach(() => { localStorage.clear(); opened.length = 0; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.restoreAllMocks(); });

describe('the story list opens on the last story (3.12)', () => {
  it('scrolls to the last opened story and marks it, without moving the focus', () => {
    localStorage.setItem(LAST_STORY_KEY, 's3');
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) { scrolled.push((this as HTMLElement).dataset.story ?? ''); };
    const before = document.activeElement;
    const h = mount();
    expect(scrolled).toEqual(['s3']);
    const row = h.querySelector('li[data-story="s3"]') as HTMLElement;
    expect(row.dataset.last).toBe('true');
    expect(row.textContent).toContain('last opened');
    expect(h.querySelectorAll('[data-last]')).toHaveLength(1);
    expect(document.activeElement).toBe(before);
  });
  it('does nothing on a fresh browser, and remembers a story once it is opened', () => {
    let scrolled = 0;
    Element.prototype.scrollIntoView = () => { scrolled++; };
    const h = mount();
    expect(scrolled).toBe(0);
    expect(h.querySelector('[data-last]')).toBeNull();
    act(() => (h.querySelector('li[data-story="s2"] .story-row') as HTMLButtonElement).click());
    expect(opened).toEqual(['s2']);
    expect(localStorage.getItem(LAST_STORY_KEY)).toBe('s2');
    expect((h.querySelector('li[data-story="s2"]') as HTMLElement).dataset.last).toBe('true');
    expect(scrolled).toBe(0); // opening one does not make the list jump
  });
});
