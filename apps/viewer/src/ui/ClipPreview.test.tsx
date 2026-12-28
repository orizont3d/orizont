// Play shows the clip: the clip's clock from the tour's step, the step's text kept for a screen reader while the
// panels are hidden, the pause control never drawn, and the interface hidden only while the preview is on.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { ClipPreview } from './ClipPreview';
import { clipStartOf, stepAtTime } from './clip-overlay';
import { playFrameRect } from '../core/play-frame';
import type { Story } from '../core/stories';

const noop = () => {};
const story = {
  id: 'x', day: 1, challenge: 'Points', place: 'cluj-napoca', theme: 'noapte', modules: [], title: { ro: 'T', en: 'T' },
  steps: [
    { duration: 4, cam: [23.6, 46.77, 13, 0, 40], title: { ro: 'Unu', en: 'One' }, text: { ro: 'Primul pas.', en: 'The first step.' } },
    { duration: 3, clip: false, cam: [23.6, 46.77, 13, 0, 40], title: { ro: 'Doi', en: 'Two' }, text: { ro: 'Doar in scroll.', en: 'Scroll only.' } },
    { duration: 5, cam: [23.6, 46.77, 13, 0, 40], title: { ro: 'Trei', en: 'Three' }, text: { ro: 'Al treilea.', en: 'The third.' } },
  ],
} as unknown as Story;

describe('the clip clock of the tour', () => {
  it('starts each step where the clip has it, the steps left out of the clip taking no time', () => {
    expect([0, 1, 2].map((i) => clipStartOf(story, i))).toEqual([0, 4, 4]);
  });
  it('finds the step on screen at a time of the clip, as the export does', () => {
    const clip = { ...story, steps: story.steps.filter((st) => st.clip !== false) };
    expect(stepAtTime(clip, 0)).toEqual({ i: 0, start: 0 });
    expect(stepAtTime(clip, 3.99)).toEqual({ i: 0, start: 0 });
    expect(stepAtTime(clip, 4)).toEqual({ i: 1, start: 4 });
  });
});

describe('the preview', () => {
  const html = (lang: 'ro' | 'en') => {
    vi.stubGlobal('window', { innerWidth: 1200, innerHeight: 900 });
    try { return renderToStaticMarkup(<ClipPreview story={story} manifest={null} lang={lang} step={2} ending={false} reducedMotion asked={['title']} showTimecode onPause={noop} onEnded={noop} />); } finally { vi.unstubAllGlobals(); }
  };
  it('keeps the step text in the page, announced', () => {
    expect(html('en')).toMatch(/aria-live="polite"[^>]*>Step 3 of 3: Three\. The third\.</);
    expect(html('ro')).toContain('Pasul 3 din 3: Trei. Al treilea.');
  });
  // Escape in Video leaves to the map, as the corner's "Map" does; the control says so
  it('has a way out for the keyboard that is not drawn (Escape\'s), and the drawing hidden from screen readers', () => {
    expect(html('en')).toMatch(/<button type="button" class="visually-hidden">Back to the map \(Escape\)<\/button>/);
    expect(html('en')).toMatch(/<canvas aria-hidden="true">/);
  });
  it('hides the interface only while the preview marks the page, the map and its paper kept', () => {
    const css = readFileSync(new URL('./clip-preview.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of css.match(/[^{}]+\{[^}]*display: none[^}]*\}/g) ?? []) for (const sel of rule.split('{')[0].split(',')) expect(sel.trim()).toMatch(/^:root\[data-clip\]/);
    expect(css).toContain(':not(.map):not(.torn-paper):not(.clip-preview)');
    expect(css).toContain('.maplibregl-control-container');
  });
});

// Video controls in the preview, never in the clip.
import { readFileSync as readSrc } from 'node:fs';
describe('the Play preview\'s controls', () => {
  const src = readSrc(new URL('./ClipPreview.tsx', import.meta.url), 'utf8');
  it('has pause / play, previous / next, a progress slider with its text, the time', () => {
    for (const s of ['t.prev', 't.next', 't.hold', 't.resume', 'role="slider"', 'aria-valuetext', 'mmss(total + endSecs)', 'is-ending']) expect(src).toContain(s);
  });
  it('holds the whole tour on the clip clock: the map, the trees and the relief driven from it', () => {
    expect(src).toMatch(/applyClipCamera\(m, cam/);
    // The effects' values come from one resolved frame (core/clip-fx.ts), set through their own setters
    expect(src).toMatch(/applyClipFx\(clipFxAt\(clip, time, /);
    const fx = readFileSync(new URL('../core/clip-fx.ts', import.meta.url), 'utf8');
    expect(fx).toMatch(/treeOrder: treeOrderAt\(clip, time\)/); expect(fx).toMatch(/treeOrder: setTreeOrder/);
    expect(fx).toMatch(/rise: riseAt\(clip, time\)/); expect(fx).toMatch(/rise: setRise/);
  });
});

describe('the preview zoom offset', () => {
  const zoomAt = (w: number) => Math.log2(w / 1920);
  it('makes the clip frame show the export\'s 1920 px ground', () => {
    expect(zoomAt(1920)).toBe(0);
    expect(playFrameRect(2560, 1440, '16x9').zoom).toBeCloseTo(0.415, 3);
    expect(playFrameRect(1280, 720, '16x9').zoom).toBeCloseTo(-0.585, 3);
  });
  it('uses the 16:9 frame\'s width, not the window\'s', () => {
    // 1920 x 1440 (4:3): the frame is 1920 x 1080, so no offset; 3000 x 1080: frame 1920 wide too.
    expect(playFrameRect(1920, 1440, '16x9').zoom).toBe(0);
    expect(playFrameRect(3000, 1080, '16x9').zoom).toBe(0);
    expect(playFrameRect(1000, 2000, '16x9').zoom).toBeCloseTo(Math.log2(1000 / 1920), 6);
  });
});
