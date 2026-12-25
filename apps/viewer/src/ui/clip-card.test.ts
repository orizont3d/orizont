import { describe, expect, it } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from '../core/stories';
import { CARD_FADE, cardTexts, drawStepCard, prepareStepCards } from './clip-card';
import type { CardColors } from './draw-cards';

// The step's card in the clip: the story's own text in full, the title only when the step has one.
const step = (o: Record<string, unknown>) => ({ cam: [0, 0, 10, 0, 0], duration: 8, text: { ro: 'text ro', en: 'text en' }, ...o });
const story = (steps: unknown[]) => ({ id: 's', day: 1, place: 'p', theme: 't', modules: [], title: { ro: 'T', en: 'T' }, steps }) as unknown as Story;
const colors: CardColors = { panel: 'rgba(4,14,20,.82)', border: '#15323d', text: '#d2ffff', secondary: '#9fd3d6', accent: '#00f6ff', ui: 'Inter, sans-serif', mono: 'monospace' };

describe('the card\'s texts', () => {
  const manifest = { trees: { count: 98685, stats: {} } } as unknown as Manifest;
  const s = story([
    step({ title: { ro: 'Titlu', en: 'Title' }, text: { ro: 'Titlu: {trees.count} de copaci[1].', en: 'Title: {trees.count} trees[1].' }, sub: { ro: 'Cheia.', en: 'The key line.' } }),
    step({ text: { ro: 'Un text lung fara titlu care nu se taie la patruzeci si doua de caractere deloc.', en: 'A long text without a title that is not cut at forty-two characters at all.' } }),
  ]);
  it('the title, the text in full with its numbers filled and its marks plain, the key line, "n / m"', () => {
    const [a] = cardTexts(s, manifest, 'en');
    expect(a).toEqual({ no: '01 / 02', title: 'Title', text: '98,685 trees (1).', sub: 'The key line.' });
    expect(cardTexts(s, manifest, 'ro')[0].text).toBe('98\u202f685 de copaci (1).');
  });
  it('a step without a title has none: never a cut of its text', () => {
    const b = cardTexts(s, manifest, 'en')[1];
    expect(b.title).toBeUndefined();
    expect(b.text).toBe('A long text without a title that is not cut at forty-two characters at all.');
    expect(b.sub).toBeUndefined();
    expect(b.no).toBe('02 / 02');
  });
});

/** A canvas that notes the text written and the opacity it was written at. */
function inkRecorder() {
  const written: [string, number][] = [];
  const fills: string[] = [], blurs: string[] = [];
  const state: Record<string, unknown> = { font: '16px x', globalAlpha: 1, filter: 'none' };
  const g = new Proxy(state, {
    get: (t, k: string) => {
      if (k === 'measureText') return (s: string) => ({ width: s.length * 8 });
      if (k === 'fillText') return (s: string) => { written.push([s, t.globalAlpha as number]); fills.push(`${s}|${t.fillStyle}`); };
      if (k === 'fill') return () => fills.push(`glass|${t.fillStyle}`);
      if (k === 'drawImage') return () => blurs.push(String(t.filter));
      if (k === 'canvas') return {};
      return k in t ? t[k] : () => undefined;
    },
    set: (t, k: string, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, written, fills, blurs, alphaOf: (text: string) => written.filter(([s]) => s.includes(text)).map(([, a]) => a) };
}

describe('the card changes with the step: the old one out, then the new one in', () => {
  const clip = story([step({ text: { ro: 'primul', en: 'first card' } }), step({ text: { ro: 'al doilea', en: 'second card' } })]);
  const { g } = inkRecorder();
  const cards = prepareStepCards(g, clip, null, 'en', 1920, 1080, '16x9', colors);

  it('the whole step: the card is fully visible once the fade is over, whatever the age', () => {
    for (const age of [CARD_FADE, 1, 4, 7.9]) {
      const r = inkRecorder();
      drawStepCard(r.g, cards, 1, age, colors);
      expect(r.alphaOf('second card')).toEqual([1]);
      expect(r.alphaOf('first card')).toEqual([]);
    }
  });
  it('at the start of a step the previous card fades out, then this one fades in: never two texts at once', () => {
    const r = inkRecorder();
    drawStepCard(r.g, cards, 1, CARD_FADE / 4, colors);
    expect(r.alphaOf('first card')[0]).toBeCloseTo(0.5, 5);
    expect(r.alphaOf('second card')).toEqual([]);
    const later = inkRecorder();
    drawStepCard(later.g, cards, 1, (CARD_FADE * 3) / 4, colors);
    expect(later.alphaOf('first card')).toEqual([]);
    expect(later.alphaOf('second card')[0]).toBeCloseTo(0.5, 5);
    for (let age = 0; age <= CARD_FADE; age += 0.01) {
      const x = inkRecorder();
      drawStepCard(x.g, cards, 1, age, colors);
      expect(x.alphaOf('first card').length && x.alphaOf('second card').length, `age ${age}`).toBeFalsy();
    }
    const start = inkRecorder();
    drawStepCard(start.g, cards, 1, 0, colors);
    expect(start.alphaOf('first card')).toEqual([1]);
    expect(start.alphaOf('second card')).toEqual([]);
  });
  it('reduced motion: no fade, the card is whole from the first frame of its step', () => {
    for (const i of [0, 1]) {
      const r = inkRecorder();
      drawStepCard(r.g, cards, i, 0, colors, false);
      expect(r.alphaOf(i ? 'second card' : 'first card')).toEqual([1]);
      expect(r.written.filter(([s]) => s.includes(i ? 'first' : 'second'))).toEqual([]);
    }
  });
  it('the first step fades in from nothing', () => {
    const r = inkRecorder();
    drawStepCard(r.g, cards, 0, 0, colors);
    expect(r.alphaOf('first card')).toEqual([]);
    const half = inkRecorder();
    drawStepCard(half.g, cards, 0, CARD_FADE / 4, colors);
    expect(half.alphaOf('first card')[0]).toBeCloseTo(0.5, 5);
  });
});

describe('the card is the theme\'s glass, with its blur where the canvas holds the map', () => {
  const clip = story([step({ text: { ro: 'text', en: 'body text' }, sub: { ro: 'cheia', en: 'the key line' } })]);
  const themed: CardColors = { ...colors, panel: 'rgba(247, 250, 251, 0.82)', text: '#06141b', accent: '#095e72' };
  const cards = prepareStepCards(inkRecorder().g, clip, null, 'en', 1920, 1080, '16x9', themed);
  it('the glass is the panel colour, the counter and the key line the key colour, the text the theme\'s', () => {
    const r = inkRecorder();
    drawStepCard(r.g, cards, 0, 5, themed);
    expect(r.fills).toContain('glass|rgba(247, 250, 251, 0.82)');
    expect(r.fills).toContain('01 / 01|#095e72');
    expect(r.fills).toContain('the key line|#095e72');
    expect(r.fills).toContain('body text|#06141b');
  });
  it('blur: a blurred copy of the frame under the glass, none without it', () => {
    const on = inkRecorder();
    drawStepCard(on.g, cards, 0, 5, themed, true, true);
    expect(on.blurs).toEqual(['blur(16px)']);
    const off = inkRecorder();
    drawStepCard(off.g, cards, 0, 5, themed, true, false);
    expect(off.blurs).toEqual([]);
  });
});

import { KIT_CARD, kitCardScale } from './clip-card';
describe('the video kit\'s chart card', () => {
  it('is 26 % x 32 % of a 16:9 frame and 72 % x 36 % of a tall one', () => {
    expect(KIT_CARD).toEqual({ wide: { w: 0.26, h: 0.32 }, tall: { w: 0.72, h: 0.36 } });
    const k = kitCardScale({ w: 1920, h: 1080, format: '16x9' }, { w: 800, h: 500 });
    expect(800 * k).toBeLessThanOrEqual(0.26 * 1920 + 1e-6);
    expect(500 * k).toBeLessThanOrEqual(0.32 * 1080 + 1e-6);
    const t = kitCardScale({ w: 1080, h: 1350, format: '4x5' }, { w: 900, h: 800 });
    expect(900 * t).toBeLessThanOrEqual(0.72 * 1080 + 1e-6);
    expect(800 * t).toBeLessThanOrEqual(0.36 * 1350 + 1e-6);
  });
});
