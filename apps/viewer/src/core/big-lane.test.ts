import { describe, expect, it } from 'vitest';
import { stories, type Story } from './stories';
import { bigSeconds, clipStory, cutStory, dataLane, FPS, landsAt, PLATFORM, slotAlpha, totalSeconds, type DataKind } from './video-timeline';

const ALL: DataKind[] = ['number', 'compare', 'conclusion', 'chart', 'big'];
const charts = (clip: Story) => (i: number) => (clip.steps[i].chart ? (i === 0 ? 4 : 0) : null);
const bigs = (clip: Story) => (i: number) => (clip.steps[i].big ? (i === 0 ? 4 : 0) : null);
const words = (t: string) => t.trim().split(/\s+/).length;

describe('the big words and the chart wait for the camera', () => {
  for (const s of stories.filter((x) => x.day >= 1 && x.day <= 5)) {
    it(`${s.id}: landed, whole for their reading time, gone before the next flight, one at a time`, () => {
      for (const clip of [clipStory(s), ...(['x', 'tiktok', 'linkedin'] as const).map((p) => cutStory(clipStory(s), PLATFORM[p].seconds))]) {
        const total = totalSeconds(clip), lane = dataLane(clip, total, ALL, charts(clip), bigs(clip));
        let start = 0;
        const starts = clip.steps.map((st) => { const a = start; start += st.duration; return a; });
        for (const x of lane.filter((y) => y.kind === 'chart' || y.kind === 'big')) {
          const i = x.step!, st = clip.steps[i];
          expect(x.start, `${x.kind} of step ${i + 1} before its camera landed`).toBeGreaterThanOrEqual(starts[i] + landsAt(clip, i) - 1e-9);
          expect(x.end, `${x.kind} of step ${i + 1} after its camera left`).toBeLessThanOrEqual(starts[i] + st.duration + 1e-9);
          if (x.kind === 'big') {
            // Faded in (0.4 s), whole for its reading time, faded out (0.4 s).
            const whole = Math.max(...Object.values(st.big!).map(words));
            expect(x.end - x.start - 0.8, `step ${i + 1}'s big words`).toBeGreaterThanOrEqual(bigSeconds(whole) - 1e-9);
            expect(bigSeconds(whole)).toBeGreaterThanOrEqual(1.2);
          }
        }
        for (let f = 0; f < total * FPS; f++) {
          const on = lane.filter((x) => slotAlpha(x, f / FPS) > 0);
          expect(on.length, `${s.id} at ${(f / FPS).toFixed(2)} s: ${on.map((x) => x.kind).join(', ')}`).toBeLessThanOrEqual(1);
        }
      }
    });
  }

  it('the full clip of every story 1-5 story keeps at least one of its big words', () => {
    for (const s of stories.filter((x) => x.day >= 1 && x.day <= 5)) {
      // The cards the story has (the clip's lane asks only for those, ui/clip-overlay.ts laneOf), the chart and the big words.
      const cards = (s as unknown as { card?: Record<string, unknown> }).card ?? {};
      const asked = ALL.filter((k) => k === 'chart' || k === 'big' || !!cards[k]);
      const clip = clipStory(s), lane = dataLane(clip, totalSeconds(clip), asked, charts(clip), bigs(clip));
      expect(lane.some((x) => x.kind === 'big'), s.id).toBe(true);
    }
  });

  it('a step with big words and a chart: the words first, then the chart, both after the landing', () => {
    const st = (duration: number, extra: object = {}) => ({ cam: [0, 0, 10, 0, 0], duration, text: { ro: '', en: '' }, ...extra });
    const clip = { steps: [st(4), st(16, { chart: 'trees.species_top', big: { ro: '5 COPACI', en: '5 TREES' } })] } as unknown as Story;
    const lane = dataLane(clip, 20, ['chart', 'big'], charts(clip), bigs(clip));
    expect(lane.map((x) => x.kind)).toEqual(['big', 'chart']);
    expect(lane[0].start).toBe(7);
    expect(lane[0].end).toBe(lane[1].start);
    expect(lane[1].end).toBe(20);
  });

  it('big words left with less than their reading time are left out, never squeezed', () => {
    const clip = { steps: [{ cam: [0, 0, 10, 0, 0], duration: 4, text: { ro: '', en: '' } }, { cam: [0, 0, 10, 0, 0], duration: 4, text: { ro: '', en: '' }, big: { ro: 'A B C D', en: 'A B C D' } }] } as unknown as Story;
    // Landed at 4 + 2.4 s: 1.6 s left, under 0.8 + 2.0 s.
    expect(dataLane(clip, 8, ['big'], undefined, bigs(clip))).toEqual([]);
  });
});
