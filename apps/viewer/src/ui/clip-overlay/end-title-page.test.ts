// Labels never over one another nor over the day's number; the pages of days in equal cells, as large as the page
// allows, the words in a narrow column against their edge.
import { describe, expect, it } from 'vitest';
import { blobRadius, pageLayout, pageSplit, placeLabels } from './end-title-draw';

const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('labels', () => {
  it('none over another nor over a reserved box', () => {
    const items = [{ x: 10, y: 10, w: 200, h: 30 }, { x: 20, y: 15, w: 200, h: 30 }, { x: 15, y: 12, w: 100, h: 30 }];
    const avoid = [{ x: 0, y: 0, w: 60, h: 60 }];
    const at = placeLabels(items, avoid, { x: 0, y: 0, w: 1000, h: 600 });
    for (let i = 0; i < at.length; i++) { expect(overlap(at[i], avoid[0])).toBe(false); for (let j = 0; j < i; j++) expect(overlap(at[i], at[j])).toBe(false); }
  });
});

describe('pages of days', () => {
  for (const [f, w, h] of [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]] as const) {
    it(`${f}: equal cells inside the region, no overlap, larger than a third of the old card`, () => {
      const { S, region } = pageSplit(w, h, f, 'L');
      const lay = pageLayout(region, [[0, 0, 1, 0.5625], [0.1, 0, 0.9, 0.5], [0, 0.1, 1, 0.5]], [2, 3, 4], S.tall, 40);
      for (const L of lay) {
        expect(L.cell.x).toBeGreaterThanOrEqual(region.x - 1); expect(L.cell.x + L.cell.w).toBeLessThanOrEqual(region.x + region.w + 1);
        expect(L.cell.y).toBeGreaterThanOrEqual(region.y - 1); expect(L.cell.y + L.cell.h).toBeLessThanOrEqual(region.y + region.h + 1);
      }
      for (let i = 0; i < lay.length; i++) for (let j = 0; j < i; j++) expect(overlap(lay[i].cell, lay[j].cell)).toBe(false);
      expect(new Set(lay.map((L) => Math.round(L.cell.w))).size).toBe(1);
      // the drawing's width on the page: at least 30 % of the frame width (16:9) / 40 % (tall; the old pages gave ~31 %)
      expect(Math.min(...lay.map((L) => L.rect.w)) / w).toBeGreaterThan(S.tall ? 0.4 : 0.3);
      // the words: narrow on 16:9 and clear of the drawings' region
      if (!S.tall) { expect(S.text.maxW / w).toBeLessThanOrEqual(0.22); expect(S.text.x >= region.x + region.w || S.text.x + S.text.maxW <= region.x).toBe(true); }
      else expect(S.text.rule[2]).toBeGreaterThan(region.y + region.h);
    });
  }
});

describe('soft edges', () => {
  it('the same irregular kind of edge on every day, its own shape, fixed', () => {
    const at = (d: number) => Array.from({ length: 36 }, (_, i) => blobRadius(d, (i / 36) * Math.PI * 2));
    for (const d of [1, 6, 17, 29]) for (const r of at(d)) { expect(r).toBeGreaterThan(0.75); expect(r).toBeLessThan(1.25); }
    expect(at(5)).toEqual(at(5));
    expect(at(5)).not.toEqual(at(6));
    const r5 = at(5); expect(Math.max(...r5) - Math.min(...r5)).toBeGreaterThan(0.05);   // irregular, not a circle
  });
});
