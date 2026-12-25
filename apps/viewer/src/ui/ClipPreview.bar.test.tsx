import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { playExportRect, type PlayFrame } from '../core/play-frame';
import type { Story } from '../core/stories';

const noop = () => {};
const story = {
  id: 'x', day: 5, challenge: 'Senses: Sight', place: 'cluj-napoca', theme: 'noapte', modules: [], title: { ro: 'T', en: 'T' },
  steps: [{ duration: 4, cam: [23.6, 46.77, 13, 0, 40], title: { ro: 'Unu', en: 'One' }, text: { ro: 'Primul.', en: 'The first.' } }],
} as unknown as Story;

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

async function render(pub: boolean, w: number, h: number, search = '') {
  vi.stubEnv('VITE_PUBLIC', pub ? '1' : ''); vi.resetModules();
  const { ClipPreview } = await import('./ClipPreview');
  vi.stubGlobal('window', { innerWidth: w, innerHeight: h, location: { search, pathname: '/', hash: '' }, devicePixelRatio: 1 });
  return renderToStaticMarkup(createElement(ClipPreview, { story, manifest: null, lang: 'en', step: 0, ending: false, reducedMotion: true, asked: ['title'], showTimecode: false, onPause: noop, onEnded: noop }));
}
const bar = (html: string) => /<div class="clip-controls[^"]*"[^>]*>([\s\S]*?)<\/div><button[^>]*class="visually-hidden"/.exec(html)?.[1] ?? '';
const px = (html: string, k: string) => Number(new RegExp(`class="clip-controls[^"]*"[^>]*style="[^"]*\\b${k}:([\\d.-]+)px`).exec(html)?.[1] ?? NaN);

describe('the public Video bar (note 6)', () => {
  it('has play / pause, the time bar and its time, the language, nothing else', async () => {
    const b = bar(await render(true, 1920, 1080));
    const buttons = [...b.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(buttons).toEqual(['⏸', 'EN', 'RO']);
    expect(b).toContain('role="slider"');
    expect(b).toMatch(/clip-time mono" aria-hidden="true">0:00 \/ /);
    for (const word of ['16:9', '9:16', '4:5', 'Whole', 'X<', 'Mastodon', 'export frame', 'Previous step', 'Next step']) expect(b).not.toContain(word);
  });
  it('A full build keeps its frame, cut, step and export controls', async () => {
    const b = bar(await render(false, 1920, 1080));
    for (const word of ['16:9', '9:16', '4:5', 'Mastodon', 'export frame', 'Previous step', 'Next step']) expect(b).toContain(word);
  });
});

describe('the Video bar and the frame, centred (note 14)', () => {
  // The window's inner sizes: a 16:9 screen and the same with a browser's bars (the frame then narrower than the window).
  const sizes: [number, number][] = [[1280, 720], [1280, 631], [1600, 900], [1600, 789], [2560, 1440], [2560, 1271]];
  for (const pub of [true, false]) for (const fmt of ['16x9', '9x16', '4x5'] as PlayFrame[]) for (const [w, h] of sizes) {
    it(`${pub ? 'public' : 'full'} ${fmt} at ${w} x ${h}: the frame and the bar centred within 1 px, the bar inside the window`, async () => {
      const f = playExportRect(w, h, fmt);
      const fw = f.w * f.scale, fh = f.h * f.scale;
      expect(Math.abs(f.x + fw / 2 - w / 2)).toBeLessThanOrEqual(1);
      expect(f.x).toBeGreaterThanOrEqual(0); expect(f.x + fw).toBeLessThanOrEqual(w + 1); expect(f.y + fh).toBeLessThanOrEqual(h + 1);
      const html = await render(pub, w, h, fmt === '16x9' ? '' : `?frame=${fmt}`);
      const left = px(html, 'left'), width = px(html, 'width'), top = px(html, 'top');
      expect(Number.isFinite(left) && Number.isFinite(width) && Number.isFinite(top)).toBe(true);
      expect(Math.abs(left + width / 2 - w / 2)).toBeLessThanOrEqual(1);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(left + width).toBeLessThanOrEqual(w - 8);
      expect(top).toBeGreaterThanOrEqual(0); expect(top).toBeLessThan(h - 44);
    });
  }
  it('wraps rather than overflows (the bar narrower than its controls under ~1600 px), 44 px targets', () => {
    const css = readFileSync(new URL('./clip-preview.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.clip-controls \{[^}]*flex-wrap: wrap/);
    expect(css).toMatch(/\.clip-controls button \{[^}]*min-width: 44px; min-height: 44px/);
  });
});
