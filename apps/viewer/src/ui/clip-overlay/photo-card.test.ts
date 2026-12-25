// The photo card. Its row, caption and point come from the manifest entry; it stands in a top corner of the safe area
// in every format and never over the middle of the map (the prisms' core); its leader is vertical then horizontal
// (ui/leader.ts), and a photo with no point has none.
import { describe, expect, it } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import { safeInsets, type Format } from '../../core/series-cards';
import { isOrthogonal, leaderPath } from '../leader';
import { MAP_CORE, PHOTO_WIDTH, drawPhotoCard, leaderEnd, photoCardAt, photoCardLayout, photoRowOf, type PhotoRow } from './photo-card';

const row = (over: Partial<PhotoRow> = {}): PhotoRow => ({ id: 'unirii', file: 'photos/23/unirii.jpg', w: 1200, h: 837, lng: 23.58818, lat: 46.77045, caption: { en: 'Piața Unirii, St. Michael\'s Church, on a November evening', ro: 'Piața Unirii, biserica Sfântul Mihail, într-o seară de noiembrie' }, ...over });
const manifest = (rows: PhotoRow[]) => ({ 'photos-23': { source: 's', license: 'l', extracted: '2026-11-22T16:00:00Z', count: rows.length, stats: { photos: rows } } }) as unknown as Manifest;
const FRAMES: [Format, number, number][] = [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]];
/** A canvas stand-in: text 0.55 em wide, every call recorded. */
function ctx() {
  const calls: { op: string; args: unknown[] }[] = [];
  let font = '10px x';
  const g = new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'measureText') return (t: string) => ({ width: t.length * 0.55 * parseFloat(/(\d+(\.\d+)?)px/.exec(font)![1]) });
      if (k === 'font') return font;
      if (k === 'calls') return calls;
      return (...args: unknown[]) => { calls.push({ op: k, args }); };
    },
    set: (_t, k: string, v) => { if (k === 'font') font = v as string; return true; },
  });
  return g as never as CanvasRenderingContext2D & { calls: typeof calls };
}
const colors = { panel: '#fbf8f3', border: '', text: '#06141b', secondary: '#2f4450', accent: '#6E1E3F', ui: 'Inter', mono: 'mono' };
const hits = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the photo card', () => {
  it('reads its row from the manifest entry; a photo the manifest does not have, or one with no caption, is not shown', () => {
    const m = manifest([row(), row({ id: 'bare', caption: { en: '', ro: '' } })]);
    expect(photoRowOf(m, { id: 'unirii' })!.w).toBe(1200);
    expect(photoRowOf(m, { id: 'unirii', key: 'photos-23' })).not.toBeNull();
    expect(photoRowOf(m, { id: 'missing' })).toBeNull();
    expect(photoRowOf(m, { id: 'bare' })).toBeNull();
    expect(photoRowOf(null, { id: 'unirii' })).toBeNull();
    expect(photoCardAt({ id: 'missing', src: 'x' }, 3, 8, m, 'en')).toBeNull();
    expect(photoCardAt(undefined, 3, 8, m, 'en')).toBeNull();
  });

  it('comes in after its `at`, fades over 0.3 s, leaves before the step ends; at once and whole with no fade (reduced motion)', () => {
    const m = manifest([row()]), card = { id: 'unirii', src: 'data/cluj-napoca/photos/23/unirii.jpg', at: 1, title: { en: 'You are here', ro: 'Ești aici' } };
    expect(photoCardAt(card, 0.9, 5, m, 'en')).toBeNull();
    expect(photoCardAt(card, 1.15, 5, m, 'en')!.alpha).toBeCloseTo(0.5, 5);
    const on = photoCardAt(card, 3, 5, m, 'ro')!;
    expect([on.alpha, on.title, on.caption, on.side]).toEqual([1, 'Ești aici', 'Piața Unirii, biserica Sfântul Mihail, într-o seară de noiembrie', 'left']);
    expect(photoCardAt(card, 4.61, 5, m, 'en')).toBeNull();
    expect(photoCardAt(card, 1.01, 5, m, 'en', false)!.alpha).toBe(1);
    expect(photoCardAt(card, 3, 5, m, 'en')).toEqual(photoCardAt(card, 3, 5, m, 'en'));   // the same frame twice
  });

  it('stands in a top corner of the safe area in 16:9, 4:5 and 9:16, small, never over the middle of the map', () => {
    for (const [format, w, h] of FRAMES) for (const side of ['left', 'right'] as const) for (const r of [row(), row({ w: 885, h: 1200 }), row({ w: 800, h: 600 })]) {
      const L = photoCardLayout(ctx(), w, h, format, { row: r, title: 'You are here', caption: r.caption.en, side }, colors);
      const s = safeInsets(format), core = { x: MAP_CORE.x * w, y: MAP_CORE.y * h, w: MAP_CORE.w * w, h: MAP_CORE.h * h };
      expect(hits(L.rect, core), `${format} ${side} ${r.w}x${r.h}`).toBe(false);
      expect(L.rect.x).toBeGreaterThanOrEqual(Math.round(w * s.left) - 1);
      expect(L.rect.x + L.rect.w).toBeLessThanOrEqual(Math.round(w * (1 - s.right)) + 1);
      expect(L.rect.y).toBe(Math.round(h * s.top));
      expect(L.rect.y + L.rect.h).toBeLessThan(h * 0.5);
      expect(L.pic.w).toBeLessThanOrEqual(Math.round(w * PHOTO_WIDTH[format]));
      expect(L.pic.h).toBeLessThanOrEqual(Math.round(h * 0.24));
      expect(L.pic.w / L.pic.h).toBeCloseTo(r.w / r.h, 1);   // the picture is never stretched
      expect(L.size).toBeGreaterThanOrEqual(Math.round(18 * (h / 1080)));   // the kit's least type
      expect(L.lines.length).toBeGreaterThanOrEqual(1); expect(L.lines.length).toBeLessThanOrEqual(6);   // The whole caption (six lines at most), never cut at three
    }
  });

  it('ties the card to its point with a vertical-then-horizontal leader and a dot; a photo with no point gets neither', () => {
    const p = { row: row(), title: 'You are here', caption: row().caption.en, side: 'left' as const, alpha: 1 };
    const [format, w, h] = FRAMES[0];
    const L = photoCardLayout(ctx(), w, h, format, p, colors);
    for (const at of [[w * 0.5, h * 0.55], [w * 0.1, h * 0.8], [w * 0.6, L.rect.y + 10]] as [number, number][]) expect(isOrthogonal(leaderPath(at, leaderEnd(L.rect, at)))).toBe(true);
    const g = ctx(), img = {} as CanvasImageSource;
    drawPhotoCard(g, w, h, format, p, img, [w * 0.5, h * 0.55], colors, 1);
    expect(g.calls.filter((c) => c.op === 'arc')).toHaveLength(2);
    expect(g.calls.filter((c) => c.op === 'drawImage')).toHaveLength(1);
    expect(g.calls.some((c) => c.op === 'fillText' && c.args[0] === 'You are here')).toBe(true);
    const g2 = ctx();
    drawPhotoCard(g2, w, h, format, p, img, null, colors, 1);
    expect(g2.calls.filter((c) => c.op === 'arc' || c.op === 'lineTo')).toHaveLength(0);
    expect(g2.calls.filter((c) => c.op === 'drawImage')).toHaveLength(1);
    // no picture decoded: nothing is drawn (no empty frame with a caption)
    const g3 = ctx();
    expect(drawPhotoCard(g3, w, h, format, p, undefined, null, colors, 1)).toBeNull();
    expect(g3.calls).toHaveLength(0);
  });
});
