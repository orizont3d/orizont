import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { storyboardCells, FLAT_PITCH } from './storyboard-grid';
import { StoryboardGrid } from '../ui/StoryboardGrid';
import type { Story } from './stories';

const step = (cam: number[], duration: number, extra = {}) => ({ cam, duration, text: { ro: 'Text ro lung al pasului', en: 'Long english step text' }, ...extra });
const story = { id: '01-test', steps: [
  step([23.6, 46.77, 12, 0, 0], 8, { title: { ro: 'Orasul', en: 'The city' } }),
  step([23.6, 46.77, 15, 30, 55.4], 12.34),
  step([0, 0, 1, 0, 0], 6, { projection: 'globe' }),
] } as unknown as Story;

describe('storyboardCells', () => {
  it('reads number, name, length, view and tilt from the story', () => {
    const c = storyboardCells(story, 'en');
    expect(c.map((x) => x.n)).toEqual([1, 2, 3]);
    expect(c[0]).toMatchObject({ name: 'The city', seconds: 8, view: '2D', pitch: 0 });
    expect(c[1]).toMatchObject({ seconds: 12.3, view: '3D', pitch: 55, bearing: 30 });
    expect(c[2].view).toBe('globe');
  });
  it('flat below FLAT_PITCH, 3D at it', () => {
    const at = (p: number) => storyboardCells({ id: 'x', steps: [step([0, 0, 1, 0, p], 1)] } as unknown as Story, 'en')[0].view;
    expect(at(FLAT_PITCH - 1)).toBe('2D');
    expect(at(FLAT_PITCH)).toBe('3D');
  });
  it('links to the story at the 1-based step the url reads, and takes the still when there is one', () => {
    const c = storyboardCells(story, 'ro', { '01-test/2': '/s.webp' });
    expect(c[1].href).toBe('?story=01-test&s=2');
    expect(c[1].still).toBe('/s.webp');
    expect(c[0].still).toBeNull();
  });
  it('the url-state parse agrees: s=2 is step index 1', () => {
    expect(readFileSync(new URL('./url-state.ts', import.meta.url), 'utf8')).toContain("state.step = Number(q.get('s')) - 1");
  });
});

describe('StoryboardGrid', () => {
  it('is a labelled list of links, one per step, the image alt empty (the name is the text), the current step marked', () => {
    const html = renderToStaticMarkup(createElement(StoryboardGrid, { story, lang: 'en', stills: { '01-test/1': '/a.webp' }, current: 1 }));
    expect(html).toContain('aria-label="Storyboard: the story steps"');
    expect(html.match(/<a /g)).toHaveLength(3);
    expect(html).toContain('<img src="/a.webp" alt=""');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('0:12 · 3D · tilt 55°');
    expect(html).toContain('0:06 · globe');
  });
});
