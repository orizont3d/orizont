// SPDX-License-Identifier: Apache-2.0
// The story page's step, as both hosts read it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the page, typed for the app only where the app calls it
import { cardGap, cardRest, endingScroll, followsScroll, readingAt, scrollGeo, scrollPlace, stepHold } from '@orizont3d/maplibre-story/layout/story-page.js';

/** Six cards 600 px apart, holds of 900 px on the 2nd and the 5th, the last card's rest the end. */
function geo() {
  const n = [0, 600, 1200, 1800, 2400, 3000], hold = [0, 900, 0, 0, 900, 0];
  const start: number[] = []; let acc = 0;
  n.forEach((v, i) => { start.push(v + acc); acc += hold[i]; });
  return { n, hold, start, max: n[n.length - 1] + acc };
}
const at = (st: number) => { const g = geo(); return readingAt(g, scrollPlace(g, st)) as { i: number; k: number; f: number; share: number }; };

describe('the step the reader is on is the step the map shows', () => {
  it('the end of the scroll is the last step, its top the first', () => {
    const g = geo();
    expect(at(g.max).k).toBe(5);
    expect(at(g.max - 1).k).toBe(5);
    expect(at(0).k).toBe(0);
  });
  it('after the last step the scroll reads the ending, from its start to its end; without one it stops there', () => {
    const g = { ...geo(), tail: 1000 }; g.max += 1000;
    expect(scrollPlace(g, g.max - 1000).end).toBeUndefined();
    expect(scrollPlace(g, g.max - 500).end).toBeCloseTo(0.5);
    expect(scrollPlace(g, g.max).end).toBe(1);
    expect(at(g.max - 1000)).toMatchObject({ k: 5 });
    expect(scrollPlace(geo(), geo().max).end).toBeUndefined();
    expect(endingScroll(0, 900)).toBe(0); expect(endingScroll(14, 900)).toBe(2100); expect(endingScroll(60, 900)).toBe(2700);
    expect(endingScroll(14, 900, true)).toBe(540);
  });
  it('a held step is its own step for the whole hold', () => {
    const g = geo();
    for (const s of [0, 0.3, 0.9]) expect(at(g.start[1] + s * g.hold[1]).k).toBe(1);
    expect(at(g.start[1] + 0.5 * g.hold[1]).share).toBeCloseTo(0.5);
  });
  it('a held step is read whole, then stands at its end until the next card takes over at its start', () => {
    const g = geo();
    expect(at(g.start[1] + g.hold[1]).share).toBe(1);
    const next = g.hold.findIndex((x, i) => i > 1 && x > 0 && g.hold[i - 1] > 0);
    for (const s of [1, 100]) expect(at(g.start[1] + g.hold[1] + s)).toMatchObject({ k: 1, share: 1 });
    if (next > 0) expect(at(g.start[next] - 1)).toMatchObject({ k: next, share: 0 });
  });
  it('between two cards the map takes the next step past half the way', () => {
    const g = geo();
    expect(at(g.start[2] + 250).k).toBe(2);
    expect(at(g.start[2] + 350).k).toBe(3);
  });
  it('the scroll moves the step only by hand, not under the tour or the video; while it lasts no other step stays', () => {
    const base = { k: 5, index: 4, touring: false, inVideo: false, hand: true };
    expect(followsScroll(base)).toBe(true);
    expect(followsScroll({ ...base, k: 4 })).toBe(false);
    expect(followsScroll({ ...base, touring: true })).toBe(false);
    expect(followsScroll({ ...base, inVideo: true })).toBe(false);
    expect(followsScroll({ ...base, hand: false })).toBe(false);
  });
});

// every story the page opens, laid out as the browser lays the list (a pad, the cards with the page's gaps, a pad),
// with short, mixed and tall cards, on a wide window and a phone
const HERE = fileURLToPath(new URL('.', import.meta.url));
const EXAMPLES = process.env.MAP_STORIES_EXAMPLES ?? join(resolve(HERE, '../../../../../../..'), 'orizont3d/maplibre-story-examples');
const BUILT = join(EXAMPLES, 'stories');
const stories = existsSync(BUILT) ? readdirSync(BUILT).flatMap((p) => (existsSync(join(BUILT, p)) && !p.includes('.') ? readdirSync(join(BUILT, p)).filter((f) => f.endsWith('.story.json')).map((f) => join(BUILT, p, f)) : [])) : [];
const NAMED = !!process.env.MAP_STORIES_EXAMPLES;

function laidOut(heights: number[], H: number, low: boolean) {
  const tops: number[] = [];
  let y = cardRest(heights[0], H, low);
  heights.forEach((h, i) => { tops.push(y); y += h + (i < heights.length - 1 ? cardGap(heights[i + 1], H, low) : 0); });
  const tail = Math.max(0, H - cardRest(heights[heights.length - 1], H, low) - heights[heights.length - 1]);
  return { tops, railH: y + tail };
}

describe.skipIf(!stories.length && !NAMED)('every story: the card in its place is the step', () => {
  it('the examples\' built stories are there', () => { expect(stories.length).toBeGreaterThan(20); });
  const H = 900;
  for (const file of stories) {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { id: string; steps: Record<string, unknown>[] };
    it(`${raw.id}`, () => {
      const N = raw.steps.length;
      for (const low of [true, false]) {
        for (const kind of ['short', 'mixed', 'tall']) {
          const heights = raw.steps.map((_, i) => (kind === 'short' ? 180 : kind === 'tall' ? Math.round(H * 1.6) : [180, 420, 760, 1300][i % 4]));
          const holds = raw.steps.map((st) => stepHold(st, H));
          const { tops, railH } = laidOut(heights, H, low);
          const geo = scrollGeo({ tops, heights, holds, H, low, railH });
          const at = (st: number) => readingAt(geo, scrollPlace(geo, st)).k;
          const where = `${raw.id} ${low ? 'wide' : 'phone'} ${kind}`;
          for (let i = 0; i < N; i++) {
            // resting, through its whole hold (the counter holds on the step while its animation plays)
            for (const sh of [0, 0.5, 1]) expect(at(Math.min(geo.max, geo.start[i] + sh * geo.hold[i])), `${where}: card ${i + 1} at rest`).toBe(i);
            // its middle at the window's middle
            const nat = tops[i] + heights[i] / 2 - H / 2, after = geo.start[i] + geo.hold[i] + Math.max(0, nat - geo.n[i]);
            const before = geo.start[i] - Math.max(0, geo.n[i] - nat);
            expect(at(Math.max(0, Math.min(geo.max, nat >= geo.n[i] ? after : before))), `${where}: card ${i + 1}'s middle at the window's middle`).toBe(i);
          }
          expect(at(0), `${where}: the top`).toBe(0);
          expect(at(geo.max), `${where}: the end`).toBe(N - 1);
        }
      }
    });
  }
});
