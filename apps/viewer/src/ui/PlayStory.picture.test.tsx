// @vitest-environment happy-dom
// A step's picture that is not there (404, a film, a broken file) is a short text in the card, never a broken image icon.
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StepPicture } from './PlayStory';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });
const mount = (src: string, lang: 'en' | 'ro' = 'en') => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(StepPicture, { src, alt: 'A photo', credit: 'Own photo', lang })));
  return host;
};

describe('a step picture that is missing', () => {
  it('shows the picture with its credit while it loads', () => {
    const h = mount('data/x/a.jpg');
    expect(h.querySelector('img')!.getAttribute('alt')).toBe('A photo');
    expect(h.querySelector('figcaption')!.textContent).toBe('Own photo');
  });
  it('a failed load becomes "Image not available." (RO "Imaginea nu este disponibilă."), no img left', () => {
    for (const [lang, text] of [['en', 'Image not available.'], ['ro', 'Imaginea nu este disponibilă.']] as const) {
      const h = mount('data/x/missing.jpg', lang);
      act(() => { h.querySelector('img')!.dispatchEvent(new Event('error')); });
      expect(h.querySelector('img')).toBeNull();
      expect(h.querySelector('figcaption')).toBeNull();
      expect(h.textContent).toBe(text);
      act(() => root!.unmount()); host!.remove(); root = host = null;
    }
  });
  it('a film is never an <img> (a broken icon on any host): "Film not shown here."', () => {
    const h = mount('data/cheile-aiudului/gopro-b.mp4');
    expect(h.querySelector('img')).toBeNull();
    expect(h.textContent).toBe('Film not shown here.');
  });
});
