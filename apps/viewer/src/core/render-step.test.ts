// One step at a progress p, the same for both ways to follow a story: camera, clock, year and elements.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareStory } from './content';
import { arrivalOf, renderAt, renderStep, secondOf, stepStart } from './render-step';
import { ELEMENT_IDS, STEP_ELEMENTS } from './step-elements';
import { fillStories, type Story } from './stories';
import { cameraAt, clipStory, clockAt, totalSeconds } from './video-timeline';

const dir = join(import.meta.dirname, '../../../../stories');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const all = Object.fromEntries(files.map((f) => [`stories/${f}`, prepareStory(JSON.parse(readFileSync(join(dir, f), 'utf8')))]));
fillStories(all as never);
const clips = files.map((f) => [f, clipStory(all[`stories/${f}`] as Story)] as const);

describe('renderStep', () => {
  it('has stories to check', () => expect(clips.length).toBeGreaterThan(0));
  for (const [f, clip] of clips) {
    it(`${f}: the scroll at p and the Video at its second give one frame`, () => {
      clip.steps.forEach((st, i) => {
        for (const p of [0, 0.5, 1]) {
          const s = renderStep(clip, i, p, { mode: 'story' }), t = secondOf(clip, i, p), v = renderAt(clip, t, { mode: 'video' });
          expect(s.i).toBe(i); expect(t).toBeLessThan(stepStart(clip, i) + st.duration);
          expect(s.camera).toEqual(v.camera); expect(s.camera).toEqual(cameraAt(clip, t));
          expect(s.clock).toBe(clockAt(clip, t)); expect(s.year).toBe(v.year);
          expect(s.elements.map((e) => [e.id, e.enter, e.out])).toEqual(v.elements.map((e) => [e.id, e.enter, e.out]));
        }
      });
    });
    it(`${f}: a step's camera stays its own to its end`, () => {
      const total = totalSeconds(clip);
      clip.steps.forEach((_, i) => { const e = renderStep(clip, i, 1, { mode: 'story' }); expect(e.i).toBe(i); expect(e.time).toBeLessThan(total); });
    });
  }
  it('the camera waits at a step\'s view to its end: the way to the next one is the next step\'s', () => {
    for (const [f, clip] of clips) clip.steps.forEach((st, i) => {
      if (i + 1 >= clip.steps.length || ['cut', 'dissolve'].includes(clip.steps[i + 1].entry ?? '')) return;
      const end = renderStep(clip, i, 1, { mode: 'story' }).camera, next = renderStep(clip, i + 1, 0, { mode: 'story' }).camera;
      // (a frame's worth of drift between the two at most)
      expect(Math.abs(end[2] - next[2]), `${f} step ${i + 1} (${st.duration} s)`).toBeLessThan(0.02);
      expect(Math.hypot(end[0] - next[0], end[1] - next[1]), `${f} step ${i + 1}`).toBeLessThan(1e-3);
      const at = arrivalOf(clip, i + 1); expect(at).toBeGreaterThanOrEqual(0); expect(at).toBeLessThanOrEqual(1);
    });
  });
  it('every element has a home, and the page draws its own only for a named exception', () => {
    for (const id of ELEMENT_IDS) { const s = STEP_ELEMENTS[id] as { home: string; exception?: string }; expect(s.home === 'page', id).toBe(!!s.exception); }
  });
});
