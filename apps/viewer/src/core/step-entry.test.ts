import { describe, expect, it } from 'vitest';
import { stories, type Story, type StoryStep } from './stories';
import { cameraAt, clipStory, paceStory, totalSeconds } from './video-timeline';
import { contiguous, DISSOLVE_S, dissolveAt, dissolves, entryOf, stillsOf, withEntries, withLinkEntries } from './step-entry';

// A step's `entry` (fly, dissolve, cut); a dissolve only between views that do not touch.
const step = (cam: StoryStep['cam'], o: Partial<StoryStep> = {}): StoryStep => ({ cam, duration: 6, text: { ro: 'r', en: 'e' }, ...o });
const story = (steps: StoryStep[], clip?: Story['clip']): Story => ({ id: 's', day: 1, challenge: 'c', place: 'cluj-napoca', title: { ro: 'T', en: 'T' }, objective: { ro: 'o', en: 'o' }, theme: 'noapte', modules: [], steps, ...(clip ? { clip } : {}) });

const centre: StoryStep['cam'] = [23.59, 46.77, 14, 0, 50];
const nextDoor: StoryStep['cam'] = [23.6, 46.772, 14.2, 20, 50]; // ~800 m away at street zoom: the frames overlap
const farAway: StoryStep['cam'] = [23.95, 46.55, 14, 0, 50]; // ~37 km away at street zoom: no overlap

describe('which views touch', () => {
  it('two street views a few hundred metres apart touch; the same zoom 37 km apart do not', () => {
    expect(contiguous(step(centre), step(nextDoor), 'cluj-napoca')).toBe(true);
    expect(contiguous(step(centre), step(farAway), 'cluj-napoca')).toBe(false);
  });
  it('a wide view reaches far: 37 km apart touch at zoom 9', () => {
    expect(contiguous(step([23.59, 46.77, 9, 0, 0]), step([23.95, 46.55, 9, 0, 0]), 'cluj-napoca')).toBe(true);
  });
  it('another place never touches, whatever the distance', () => {
    expect(contiguous(step(centre), step(centre, { place: 'floresti' }), 'cluj-napoca')).toBe(false);
  });
});

describe('the entry as played', () => {
  it('a dissolve between views that do not touch, a flight between views that do (continuity)', () => {
    const s = story([step(centre), step(farAway, { entry: 'dissolve' }), step(nextDoor, { entry: 'dissolve' }), step(centre, { entry: 'dissolve' })]);
    expect([0, 1, 2, 3].map((i) => entryOf(s, i))).toEqual(['fly', 'dissolve', 'dissolve', 'fly']);
  });
  it('a step with its own dissolve (hold or length) dissolves even between touching views', () => {
    const s = story([step(centre), step(nextDoor, { entry: 'dissolve', dissolveS: 2 }), step(centre, { entry: 'dissolve', dissolveHold: 0.5 })]);
    expect([1, 2].map((i) => entryOf(s, i))).toEqual(['dissolve', 'dissolve']);
  });
  it('the first step has none; a cut is a cut; the old `cut: true` reads as one', () => {
    const s = story([step(centre, { entry: 'dissolve' }), step(nextDoor, { entry: 'cut' }), step(centre, { cut: true })]);
    expect([0, 1, 2].map((i) => entryOf(s, i))).toEqual(['fly', 'cut', 'cut']);
  });
  it('steps left out of the clip are passed over: the jump is measured from the clip\'s step before', () => {
    const s = story([step(centre), step(farAway, { clip: false }), step(nextDoor, { entry: 'dissolve' })]);
    expect(entryOf(s, 2)).toBe('fly');
  });
  it('withEntries: a dissolve or a cut lands at once (cut: true), a dissolve that touches becomes a flight', () => {
    const s = withEntries(story([step(centre), step(farAway, { entry: 'dissolve' }), step(nextDoor, { entry: 'dissolve' }), step(centre, { entry: 'dissolve' })]));
    expect(s.steps.map((st) => [st.entry, st.cut])).toEqual([[undefined, undefined], ['dissolve', true], ['dissolve', true], [undefined, undefined]]);
    const clip = clipStory(paceStory(s));
    // The camera is on the new view from the dissolving step's first frame (no flight).
    const at1 = clip.steps[0].duration;
    expect(cameraAt(clip, at1 + 0.01).slice(0, 3)).toEqual(farAway.slice(0, 3));
  });
});

describe('the default: no story changes', () => {
  it("only the chosen stories ask for an entry; the others come back as they are", () => {
    expect(stories.length).toBeGreaterThan(0);
    for (const s of stories.filter((x) => x.id !== '08-utopia-cluj' && x.id !== '25-cer-cultural-cluj' && x.id !== '00-realism-demo-cluj' && x.id !== '00-realism-detail-cluj' /* The detail demo */ && x.id !== '13-interactiuni-cluj' && x.id !== '17-cybercity-cluj' && x.id !== '17-lumina-cluj' /* From the station to Borhanci, a dissolve between two low views */ && x.id !== '19-miros-cluj' && x.id !== '24-trafic-floresti-cluj' /* From the street's top view a dissolve into the next step */)) {
      expect(withEntries(s)).toBe(s);
      expect(stillsOf(s)).toBe(s);
      expect(s.steps.some((st) => st.entry !== undefined) || s.clip?.reducedMotion === 'dissolve', s.id).toBe(false);
      expect(dissolves(s, true), s.id).toBe(false);
    }
  });
  it('a story without entries: the same camera frame for frame, never a dissolve', () => {
    const plain = story([step(centre), step(farAway), step(nextDoor)]);
    for (let t = 0; t < totalSeconds(plain); t += 0.25) expect(dissolveAt(plain, t, true)).toBe(0);
    const a = clipStory(paceStory(plain)), b = clipStory(paceStory(withEntries(plain)));
    for (let t = 0; t < totalSeconds(a); t += 0.25) expect(cameraAt(b, t)).toEqual(cameraAt(a, t));
  });
});

describe('the dissolve on the clip\'s clock', () => {
  const clip = clipStory(paceStory(withEntries(story([step(centre), step(farAway, { entry: 'dissolve' }), step(nextDoor)]))));
  const at = clip.steps[0].duration;
  it('all of the old frame at the step\'s first frame, none after DISSOLVE_S, going down in between', () => {
    expect(DISSOLVE_S).toBeGreaterThanOrEqual(0.4);
    expect(DISSOLVE_S).toBeLessThanOrEqual(0.5);
    expect(dissolveAt(clip, at)).toBe(1);
    expect(dissolveAt(clip, at + DISSOLVE_S)).toBe(0);
    let last = 1;
    for (let u = 0.01; u < DISSOLVE_S; u += 0.01) { const k = dissolveAt(clip, at + u); expect(k).toBeLessThan(last); last = k; }
  });
  it('nothing on the first step or on a step that flies in', () => {
    expect(dissolveAt(clip, 0)).toBe(0);
    expect(dissolveAt(clip, at + clip.steps[1].duration + 0.01)).toBe(0);
    expect(dissolves(clip)).toBe(true);
  });
  it('reduced motion with `reducedMotion: "dissolve"`: still frames, each step dissolving into the next', () => {
    const rm = clipStory(paceStory(story([step(centre), step(nextDoor), step(farAway)], { reducedMotion: 'dissolve' })));
    const t1 = rm.steps[0].duration, t2 = t1 + rm.steps[1].duration;
    expect(dissolveAt(rm, t1, true)).toBe(1);
    expect(dissolveAt(rm, t2, true)).toBe(1);
    expect(dissolveAt(rm, t1, false)).toBe(0);
    const st = stillsOf(rm);
    expect(st.clip?.reducedMotion).toBe('stills');
    expect(stillsOf(rm)).toBe(st);
    // The still frame: the step's own view from its first frame (no flight under reduced motion).
    expect(cameraAt(st, t1 + 0.01, true).slice(0, 2)).toEqual(nextDoor.slice(0, 2));
  });
});

describe('the link can ask for the dissolves (entry=dissolve), for a look before the story says so', () => {
  const s = story([step(centre), step(farAway), step(nextDoor), step(centre, { entry: 'fly' })]);
  it('the jumps that do not touch dissolve, the rest fly, a step\'s own entry kept', () => {
    const l = withLinkEntries(s, '?story=s&entry=dissolve');
    expect(l.steps.map((st) => st.entry)).toEqual([undefined, 'dissolve', 'dissolve', undefined]);
  });
  it('nothing in the link: the story itself', () => {
    expect(withLinkEntries(s, '?story=s')).toBe(s);
    expect(withLinkEntries(s, '?entry=cut')).toBe(s);
  });
});


describe('a dissolve that holds the old frame while the new view loads', () => {
  it('whole for dissolveHold s, then gone over dissolveS s; the rest as before', () => {
    const clip = { id: 'x', steps: [{ duration: 5, cam: [0, 0, 10, 0, 0] }, { duration: 5, cam: [10, 10, 10, 0, 0], entry: 'dissolve', dissolveHold: 1, dissolveS: 0.5 }] } as never;
    expect(dissolveAt(clip, 5.0)).toBe(1);
    expect(dissolveAt(clip, 5.9)).toBe(1);
    expect(dissolveAt(clip, 6.25)).toBeCloseTo(0.5, 6);
    expect(dissolveAt(clip, 6.6)).toBe(0);
  });
});
