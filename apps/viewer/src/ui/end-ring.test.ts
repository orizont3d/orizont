// SPDX-License-Identifier: Apache-2.0
// The ending's ring of days: a story of the series has a picture and a theme for each day, one that is not in it has no
// ring; the ring is centred on the frame, and in Story it and the credit line keep clear of the page's panel.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seriesList, seriesRing } from '../core/series-days';
import { storySourceFiles } from '../core/content';
import { endLayout, endRing, endTop } from './end-card-draw';

const c = { ui: 'sans-serif', mono: 'monospace', display: 'serif' };
const pen = () => { let font = '10px x'; return { get font() { return font; }, set font(v: string) { font = v; }, measureText: (s: string) => ({ width: s.length * Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1]) * 0.55 }) } as never; };

describe('the ring of days', () => {
  it('has the 30 pictures and themes for every story of the series here', () => {
    expect(existsSync(join(import.meta.dirname, '../../../../stories/series/days.json'))).toBe(true);
    if (!seriesList) return;   // an app with content of its own may have no series
    const mine = Object.values(storySourceFiles).filter((s) => seriesList!.days.some((d) => d.story === s.id));
    expect(mine.length).toBeGreaterThan(0);
    for (const s of mine) for (let d = 1; d <= 30; d++) { expect(seriesRing(s)!.picture(d), `day ${d}`).toBeTruthy(); expect(seriesRing(s)!.theme(d), `day ${d}`).toBeTruthy(); }
  });
  it('is not given to a story outside the series, nor to a day without its picture', () => {
    const list = { title: 'S', days: [{ day: 11, theme: 'Sound', story: 'mine' }] };
    expect(seriesRing({ id: 'mine', day: 11 }, list, { 11: 'a.webp' })?.theme(11)).toBe('Sound');
    expect(seriesRing({ id: 'other', day: 11 }, list, { 11: 'a.webp' })).toBeNull();
    expect(seriesRing({ id: 'mine', day: 11 }, list, {})).toBeNull();
    expect(seriesRing({ id: 'mine', day: 11 }, null, { 11: 'a.webp' })).toBeNull();
  });
  for (const [w, h] of [[1869, 1083], [1440, 780], [1280, 640]] as const) it(`is centred on ${w} x ${h} and clear of the panel`, () => {
    const clear = { w: 428, h: 196 }, g = pen();
    const bottom = endLayout(g, w, h, '16x9', { day: 11, lang: 'en', source: 'OpenStreetMap contributors, ODbL', logo: null }, c).ringBottom;
    const cards = endRing(11, w, h, '16x9', bottom, clear);
    expect(cards).toHaveLength(30);
    expect(cards.find((b) => b.day === 11)!.x).toBeCloseTo(w / 2, 3);
    for (const b of cards) expect(b.x - b.w / 2 < clear.w && b.y - b.h / 2 < clear.h, `day ${b.day}`).toBe(false);
    const top = endTop(g, w, h, '16x9', 'en', c, clear);
    expect(w / 2 - top.room / 2).toBeGreaterThanOrEqual(clear.w - 0.5);
  });
});

describe('the line under the day', () => {
  const list = { title: 'S', days: [{ day: 11, theme: 'Sound', story: 'mine', inspired: { by: 'A Name', took: { en: 'a way to draw it', ro: 'un fel de a desena' } } }, { day: 12, theme: 'Power', story: 'next' }] };
  it('says whose work the day is inspired by and what it took, only where the list has it', () => {
    const ring = seriesRing({ id: 'mine', day: 11 }, list, { 11: 'a', 12: 'b' })!;
    expect(ring.inspired('en')).toBe('Inspired by A Name · a way to draw it');
    expect(ring.inspired('ro')).toBe('Inspirată de A Name · un fel de a desena');
    expect(seriesRing({ id: 'next', day: 12 }, list, { 11: 'a', 12: 'b' })!.inspired('en')).toBeNull();
  });
  for (const [format, w, h] of [['16x9', 1869, 1083], ['16x9', 1280, 640], ['9x16', 1080, 1920], ['4x5', 1080, 1350]] as const) it(`stands whole between the day and the sources on ${format} ${w} x ${h}, in both languages`, () => {
    for (const d of seriesList?.days.filter((x) => x.inspired) ?? []) for (const lang of ['en', 'ro'] as const) {
      const said = seriesRing({ id: d.story, day: d.day }, seriesList, { [d.day]: 'a' })!.inspired(lang)!;
      const { lines } = endLayout(pen(), w, h, format, { day: d.day, lang, inspired: said, source: 'OpenStreetMap contributors, ODbL · Overture Maps Foundation', logo: null }, c);
      const px = (font: string) => Number(/([\d.]+)px/.exec(font)![1]);
      const day = lines.find((l) => /\/30$/.test(l.text))!, mine = lines.filter((l) => l.align === 'center' && l !== day), foot = Math.min(...lines.filter((l) => l.align === 'right').map((l) => l.y - px(l.font)));
      expect(mine.map((l) => l.text).join(' ').replace(/ · /g, ' ')).toBe(said.replace(/ · /g, ' '));
      let above = day.y;
      for (const l of mine) { expect(l.y - px(l.font) * 0.8, l.text).toBeGreaterThan(above); above = l.y; expect(l.text.length * px(l.font) * 0.55, l.text).toBeLessThanOrEqual(l.max); }
      expect(above).toBeLessThan(foot);
    }
  });
});

describe('the foot of the end card', () => {
  const day = { day: 11, lang: 'en' as const, logo: {} as ImageBitmap };
  it('has the sources alone: no count of features, no amount of data', () => {
    const { lines } = endLayout(pen(), 1869, 1083, '16x9', { ...day, source: 'OpenStreetMap contributors, ODbL' }, c);
    expect(lines.map((l) => l.text)).toEqual(['OpenStreetMap contributors, ODbL', 'Day 11/30']);
  });
  it('keeps the logo off a long source line', () => {
    const at = (source: string) => { const l = endLayout(pen(), 1869, 1083, '16x9', { ...day, source }, c); return { foot: l.logo!.y + l.logo!.h, line: l.lines[0]!.y }; };
    const short = at('OpenStreetMap'), long = at(Array.from({ length: 9 }, () => 'OpenStreetMap contributors').join(' · '));
    expect(short.foot).toBeCloseTo(short.line, 3); expect(long.foot).toBeLessThan(long.line);
  });
});
