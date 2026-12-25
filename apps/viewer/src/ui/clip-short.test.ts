import { describe, expect, it } from 'vitest';
import { featureLines, lineBottom, lineFont, PHONE_LINE, shortLineLayout, shortRoom } from './clip-short';
import { isTop, sourceRow, TOP_BAND, TOP_TYPE } from './clip-layout';
import { safeInsets } from '../core/series-cards';
import { EXPORT_SIZE } from '../core/video-timeline';
import { cuesOf } from '../core/subtitles';
import { isShort, lineAt, lineSlots } from '../core/short-lines';
import type { Story } from '../core/stories';

// The clip's short line and the cartouche of one mapped tree.
describe('the cartouche of one mapped tree', () => {
  it('says what the data has, and that the species is unknown when it is', () => {
    const en = featureLines({ id: 'n/4191208086', species: null, common: null, dbh: null, src: 'osm' }, 'en');
    expect(en.head).toBe('OpenStreetMap · node 4191208086');
    expect(en.tag).toBe('natural = tree');
    expect(en.rows).toEqual(['Species: unknown', 'Trunk: unknown']);
    expect(featureLines({ id: 'n/4191208086' }, 'ro').rows).toEqual(['Specia: necunoscută', 'Trunchiul: necunoscut']);
    expect(featureLines({ id: 'n/1', species: 'Tilia cordata', common: 'tei', dbh: 32 }, 'en').rows).toEqual(['Species: Tilia cordata (tei)', 'Trunk: 32 cm']);
  });
});

describe('the short line on the frame', () => {
  it('small and low: above the source band, inside the safe area, the cards above it; in 9:16 and 4:5 too, a little bigger', () => {
    const measure = (t: string, font: string) => t.length * parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)![1]) * 0.56;
    for (const f of ['16x9', '9x16', '4x5', '1x1'] as const) {
      const [w, h] = EXPORT_SIZE[f];
      const { size, max } = lineFont(w, h, f);
      expect(size).toBeGreaterThanOrEqual(14 * Math.min(w, h) / 1080);
      expect(size).toBeLessThan(h * 0.05);
      expect(max).toBeLessThanOrEqual(w);
      if (isTop(f)) {
        // At the foot, just above the source row, in the safe width (the platform's buttons on
        // the right), 10-15 % bigger than the top card's title; the free band above it.
        expect(size).toBeCloseTo(TOP_TYPE.title * PHONE_LINE * w, 6);
        expect(PHONE_LINE).toBeGreaterThanOrEqual(1.1); expect(PHONE_LINE).toBeLessThanOrEqual(1.2); // 1.18, at least 40 px at 1080 wide
        for (const rows of [1, 2]) {
          const { r } = shortLineLayout(w, h, f, 'In 2013, 300 trees were on the map, put there by people.', 'Inter', measure, rows);
          const src = sourceRow(w, h, f, false, rows), s = safeInsets(f);
          expect(r.y + r.h).toBeLessThanOrEqual(src.y);
          expect(src.y - (r.y + r.h)).toBeLessThan(0.03 * h);
          expect(r.y).toBeGreaterThan(h * TOP_BAND.top);
          expect(r.x).toBeGreaterThanOrEqual(s.left * w - 1e-6); expect(r.x + r.w).toBeLessThanOrEqual(w - s.right * w + 1e-6);
          expect(src.y + src.h).toBeLessThanOrEqual(h * (1 - s.bottom) + 1e-6);
        }
        expect(shortRoom(w, h, f).bottom).toBeLessThan(lineBottom(w, h, f) - 2 * size);
        continue;
      }
      expect(lineBottom(w, h, f)).toBeGreaterThan(h * 0.6);
      expect(shortRoom(w, h, f).bottom).toBeLessThan(lineBottom(w, h, f) - 2 * size);
    }
  });
});

describe('a clip in short lines', () => {
  const st = (duration: number, short?: { text: { en: string; ro: string }; at?: number; to?: number }[]) => ({ cam: [0, 0, 1, 0, 0], duration, text: { en: 'The long text of the app.', ro: 'Textul lung.' }, short });
  const clip = { id: 't', day: 1, clip: { text: 'short' }, steps: [st(5, [{ text: { en: 'One.', ro: 'Unu.' }, at: 1 }]), st(6, [{ text: { en: 'Two.', ro: 'Doi.' }, at: 1 }, { text: { en: 'Three.', ro: 'Trei.' }, at: 3, to: 5 }]), st(4)] } as unknown as Story;
  it('times each line on the clip\'s clock: in at its moment, out where the next comes in or at its `to`', () => {
    expect(isShort(clip)).toBe(true);
    expect(lineSlots(clip).map((l) => [l.text.en, l.start, l.end])).toEqual([['One.', 1, 6], ['Two.', 6, 8], ['Three.', 8, 10]]);
    expect(lineAt(lineSlots(clip), 0.5)).toBeNull();
    expect(lineAt(lineSlots(clip), 3)!.slot.text.en).toBe('One.');
    expect(lineAt(lineSlots(clip), 3)!.alpha).toBe(1);
    expect(lineAt(lineSlots(clip), 1.15)!.alpha).toBeCloseTo(0.5, 6);
    expect(lineAt(lineSlots(clip), 1.15, false)!.alpha).toBe(1);
    expect(lineSlots({ ...clip, clip: {} })).toEqual([]);
  });
  it('the subtitle files say the lines at their moments, not the long texts', () => {
    const cues = cuesOf(clip, null, 'ro');
    expect(cues.map((c) => c.text)).toEqual(['Unu.', 'Doi.', 'Trei.']);
    expect(cues[0].start).toBe(1);
    expect(cues[2].end).toBeLessThan(10);
  });
  it("the clip's last line, there to the end, keeps its cue while it is on screen: out with the cards at the fly-out's start", () => {
    const last = { ...clip, steps: [clip.steps[0], st(6, [{ text: { en: 'Two.', ro: 'Doi.' }, at: 1 }])] } as Story;
    const cues = cuesOf(last, null, 'ro');
    expect(cues[1].end).toBeCloseTo(11 + 0.5 - 0.08);
  });
  it('a cut that shortens a step keeps its lines inside it and in order', () => {
    const cut = { ...clip, steps: [clip.steps[0], { ...clip.steps[1], duration: 2 }] } as Story;
    const s = lineSlots(cut);
    for (let k = 1; k < s.length; k++) expect(s[k].start).toBeGreaterThanOrEqual(s[k - 1].start);
    expect(s[s.length - 1].start).toBeLessThan(7);
  });
});
