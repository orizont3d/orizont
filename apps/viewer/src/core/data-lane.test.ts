// One idea per frame. The number, the comparison, the fact, the conclusion and a step's chart take
// turns in one lane; the one fades out before the next fades in.
import { describe, expect, it } from 'vitest';
import { stories, type Story } from './stories';
import { clipStory, cutStory, dataLane, FPS, PLATFORM, slotAlpha, totalSeconds, type DataKind } from './video-timeline';

const ALL: DataKind[] = ['number', 'compare', 'conclusion', 'chart'];
const charts = (clip: Story) => (i: number) => (clip.steps[i].chart ? (i === 0 ? 4 : 0) : null);

describe('one data element at a time', { timeout: 60000 }, () => {
  it('in every cut of days 1-5, never two data elements visible in the same frame', () => {
    for (const s of stories.filter((x) => x.day >= 1 && x.day <= 5)) {
      for (const clip of [clipStory(s), ...(['x', 'tiktok', 'linkedin'] as const).map((p) => cutStory(clipStory(s), PLATFORM[p].seconds))]) {
        const total = totalSeconds(clip), lane = dataLane(clip, total, ALL, charts(clip));
        for (let f = 0; f < total * FPS; f++) {
          const on = lane.filter((x) => slotAlpha(x, f / FPS) > 0);
          expect(on.length, `${s.id} at ${(f / FPS).toFixed(2)} s: ${on.map((x) => x.kind).join(', ')}`).toBeLessThanOrEqual(1);
        }
        // Each chart stays inside its own step.
        let start = 0;
        const starts = clip.steps.map((st) => { const a = start; start += st.duration; return a; });
        for (const x of lane.filter((y) => y.kind === 'chart')) {
          expect(x.start).toBeGreaterThanOrEqual(starts[x.step!] - 1e-9);
          expect(x.end).toBeLessThanOrEqual(starts[x.step!] + clip.steps[x.step!].duration + 1e-9);
        }
      }
    }
  });
  it('a step with the number and a chart shows them one after the other within the step', () => {
    const st = (duration: number, chart?: string) => ({ cam: [0, 0, 10, 0, 0], duration, text: { ro: '', en: '' }, ...(chart ? { chart } : {}) });
    const clip = { steps: [st(4), st(16, 'trees.species_top')] } as unknown as Story;
    const lane = dataLane(clip, 20, ['number', 'chart'], charts(clip));
    // The chart once the camera has landed (4 s + a 3 s flight), the number after the chart's 3 s.
    expect(lane.map((x) => x.kind)).toEqual(['chart', 'number']);
    expect(lane[0].start).toBe(7);
    expect(lane[1].start).toBeCloseTo(10, 6);
    expect(lane[0].end).toBe(lane[1].start);
    expect(slotAlpha(lane[0], 9.8) > 0 && slotAlpha(lane[1], 9.8) > 0).toBe(false);
    expect(slotAlpha(lane[1], 10.2) > 0 && slotAlpha(lane[0], 10.2) > 0).toBe(false);
  });
  it('the comparison no longer overlaps the conclusion band', () => {
    const clip = { steps: [{ cam: [0, 0, 10, 0, 0], duration: 30, text: { ro: '', en: '' } }] } as unknown as Story;
    const lane = dataLane(clip, 30, ['number', 'compare', 'conclusion']);
    expect(lane.map((x) => x.kind)).toEqual(['number', 'compare', 'conclusion']);
    for (let j = 1; j < lane.length; j++) expect(lane[j].start).toBeGreaterThanOrEqual(lane[j - 1].end);
  });
});
