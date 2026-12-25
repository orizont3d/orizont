import { describe, expect, it } from 'vitest';
import { DEFAULT_FOV, PLAN_FOV } from './plan';
import { stories, type Story, type StoryStep } from './stories';
import { clipStory, paceStory, totalSeconds } from './video-timeline';
import { fovAt, fovOf, LENSES, lensesOf, usesFov, withLinkLens } from './step-fov';

// A step's lens, moved with the camera; a story without one never touches the map's field of view.
const step = (cam: StoryStep['cam'], o: Partial<StoryStep> = {}): StoryStep => ({ cam, duration: 6, text: { ro: 'r', en: 'e' }, ...o });
const story = (steps: StoryStep[]): Story => ({ id: 's', day: 1, challenge: 'c', place: 'cluj-napoca', title: { ro: 'T', en: 'T' }, objective: { ro: 'o', en: 'o' }, theme: 'noapte', modules: [], steps });
const a: StoryStep['cam'] = [23.59, 46.77, 14, 0, 50], b: StoryStep['cam'] = [23.65, 46.75, 13, 40, 40];

describe('the lenses', () => {
  it('as a full-frame camera\'s vertical angle: wide 24 mm, portrait 85 mm, tele 200 mm; normal MapLibre\'s own; plan 1 degree', () => {
    expect(LENSES.wide).toBeCloseTo(53.13, 2);
    expect(LENSES.normal).toBe(DEFAULT_FOV);
    expect(LENSES.portrait).toBeCloseTo(16.07, 2);
    expect(LENSES.tele).toBeCloseTo(6.87, 2);
    expect(LENSES.plan).toBe(PLAN_FOV);
    expect(fovOf({ fov: 'tele' })).toBe(LENSES.tele);
    expect(fovOf({ fov: 20 })).toBe(20);
    expect(fovOf({})).toBeUndefined();
  });
});

describe('the default: no story changes', () => {
  it("only the chosen stories name a lens; two lenses a day at most", () => {
    expect(stories.length).toBeGreaterThan(0);
    for (const s of stories) {
      expect(usesFov(s), s.id).toBe(['08-utopia-cluj', '00-realism-demo-cluj' , '00-realism-detail-cluj' /* The detail demo */, '23-gust-cluj' ].includes(s.id));
      expect(lensesOf(s).length, s.id).toBeLessThanOrEqual(2);
    }
    const plain = clipStory(paceStory(story([step(a), step(b)])));
    for (let t = 0; t < totalSeconds(plain); t += 0.25) expect(fovAt(plain, t)).toBeNull();
  });
});

describe('the lens moves with the camera', () => {
  const clip = clipStory(paceStory(story([step(a), step(b, { fov: 'tele' }), step(a)])));
  const flyOf = (st: StoryStep) => st.fly ?? Math.min(3, st.duration * 0.6);
  const at1 = clip.steps[0].duration, fly = flyOf(clip.steps[1]), at2 = at1 + clip.steps[1].duration;
  it('the normal lens on a step without one, the step\'s own once landed', () => {
    expect(fovAt(clip, 1)).toBe(DEFAULT_FOV);
    expect(fovAt(clip, at1 + fly + 0.01)).toBe(LENSES.tele);
    expect(fovAt(clip, at2 + flyOf(clip.steps[2]) + 0.01)).toBe(DEFAULT_FOV);
  });
  it('over the flight it narrows steadily from the old angle to the new one, never past them', () => {
    expect(fly).toBeGreaterThan(0);
    let last = DEFAULT_FOV + 1e-9;
    for (let u = 0; u <= fly; u += fly / 40) {
      const f = fovAt(clip, at1 + u)!;
      expect(f).toBeLessThanOrEqual(last);
      expect(f).toBeGreaterThanOrEqual(LENSES.tele - 1e-9);
      last = f;
    }
  });
  it('under reduced motion the step\'s lens at once; a function of the clip time alone', () => {
    expect(fovAt(clip, at1 + 0.01, true)).toBe(LENSES.tele);
    expect(fovAt(clip, at1 + fly / 2)).toBe(fovAt(clip, at1 + fly / 2));
  });
  it('a lens counts once however many steps use it', () => {
    expect(lensesOf(story([step(a, { fov: 'tele' }), step(b, { fov: 'tele' }), step(a, { fov: 20 })]))).toEqual(['tele', '20']);
  });
});

describe('Vertigo (M9) probe: a field of view changed at a fixed zoom is a dolly zoom in MapLibre', () => {
  // MapLibre's transform: the ground's scale at the centre comes from the zoom alone; the camera stands
  // 0.5 / tan(fov / 2) x the viewport's height from the centre. A narrower lens at the same zoom moves the camera back by
  // that ratio and the centre keeps its size: the dolly zoom.
  const distance = (fov: number, height: number) => (0.5 / Math.tan((fov * Math.PI) / 360)) * height;
  it('normal to tele: the camera 5.6 times farther, the centre the same size', () => {
    expect(distance(LENSES.tele, 1080) / distance(LENSES.normal, 1080)).toBeCloseTo(5.56, 1);
  });
});

describe('the link can give a step a lens (lens=2:tele), for a look before the story says so', () => {
  const s = story([step(a), step(b), step(a)]);
  it('steps counted from 1, a lens or degrees (kept within MapLibre\'s 0.1-150)', () => {
    expect(withLinkLens(s, '?lens=2:tele,3:20').steps.map((st) => st.fov)).toEqual([undefined, 'tele', 20]);
    expect(withLinkLens(s, '?lens=1:500').steps[0].fov).toBe(150);
  });
  it('nothing usable in the link: the story itself', () => {
    expect(withLinkLens(s, '')).toBe(s);
    expect(withLinkLens(s, '?lens=9:tele')).toBe(s);
    expect(withLinkLens(s, '?lens=2:fisheye')).toBe(s);
  });
});

