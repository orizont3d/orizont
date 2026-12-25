import { afterEach, describe, expect, it } from 'vitest';
import { stories, type Story, type StoryStep } from './stories';
import { entrancesOf, floorLift, floorList, floorsApartAt, floorsApartWanted, floorsInClip, floorsMoving, FLOORS_APART, onFloorsApart, resetFloors, setFloorsApart, setFloorsClip } from './floor-explode';
import type { IndoorFeature } from './indoor';

// The building's floors apart and back; nothing moves unless asked.
afterEach(() => resetFloors());

const step = (o: Partial<StoryStep> = {}): StoryStep => ({ cam: [23.59, 46.77, 17, 0, 60], duration: 6, text: { ro: 'r', en: 'e' }, ...o });
const story = (steps: StoryStep[]): Story => ({ id: 's', day: 15, challenge: 'c', place: 'cluj-napoca', title: { ro: 'T', en: 'T' }, objective: { ro: 'o', en: 'o' }, theme: 'noapte', modules: [], steps });

describe('the default: the floors together, nothing moves', () => {
  it('together at any time until asked; no lift at any floor', () => {
    for (const t of [0, 1, 100]) expect(floorsApartAt(t)).toBe(0);
    expect(floorLift(3, 0)).toBe(0);
    expect(floorLift(-2, 0)).toBe(0);
    expect(floorsMoving(5)).toBe(false);
  });
  it('no story takes them apart yet: every clip leaves the live state alone (null)', () => {
    for (const s of stories) expect(floorsInClip(s, 1), s.id).toBeNull();
  });
});

describe('the button', () => {
  it('apart over FLOORS_APART.seconds, eased, from where they are; back the same way', () => {
    setFloorsApart(true, false, 10);
    expect(floorsApartWanted()).toBe(true);
    expect(floorsApartAt(10)).toBe(0);
    expect(floorsApartAt(10 + FLOORS_APART.seconds / 2)).toBeCloseTo(0.5, 6);
    expect(floorsApartAt(10 + FLOORS_APART.seconds)).toBe(1);
    expect(floorsMoving(10.1)).toBe(true);
    expect(floorsMoving(10 + FLOORS_APART.seconds + 0.01)).toBe(false);
    setFloorsApart(false, false, 20);
    expect(floorsApartAt(20)).toBe(1);
    expect(floorsApartAt(20 + FLOORS_APART.seconds)).toBe(0);
  });
  it('reduced motion: at once', () => {
    setFloorsApart(true, true, 10);
    expect(floorsApartAt(10)).toBe(1);
    expect(floorsMoving(10)).toBe(false);
  });
  it('the upper floors go up, the basements down, the ground floor stays', () => {
    expect(floorLift(2, 1)).toBe(2 * FLOORS_APART.gap);
    expect(floorLift(-1, 1)).toBe(-FLOORS_APART.gap);
    expect(floorLift(0, 1)).toBe(0);
  });
  it('the layer hears every change', () => {
    let n = 0;
    const off = onFloorsApart(() => n++);
    setFloorsApart(true); setFloorsClip(0.5); setFloorsClip(0.5); setFloorsClip(null);
    off(); setFloorsApart(false);
    expect(n).toBe(3);
  });
});

describe('in a clip (a step\'s floorsApart, on the clip\'s clock)', () => {
  const s = story([step(), step({ floorsApart: 1 })]);
  it('together before the step asks, apart over 1.2 s from its moment, apart to the step\'s end', () => {
    expect(floorsInClip(s, 3)).toBe(0);
    expect(floorsInClip(s, 6 + 1)).toBe(0);
    expect(floorsInClip(s, 6 + 1 + FLOORS_APART.seconds / 2)).toBeCloseTo(0.5, 6);
    expect(floorsInClip(s, 11.9)).toBe(1);
  });
  it('reduced motion: apart at its moment, at once', () => {
    expect(floorsInClip(s, 6.99, true)).toBe(0);
    expect(floorsInClip(s, 7, true)).toBe(1);
  });
  it('the clip\'s value wins over the button while it plays, the button\'s again after', () => {
    setFloorsApart(true, true, 0);
    setFloorsClip(0.25);
    expect(floorsApartAt(0)).toBe(0.25);
    setFloorsClip(null);
    expect(floorsApartAt(0)).toBe(1);
  });
});

describe('the floors\' list and the entrances, from the data alone', () => {
  const f = (kind: string, levels: number[], name?: string, type = 'Polygon', coordinates: unknown = []) => ({ geometry: { type, coordinates }, properties: { kind, levels, name } }) as IndoorFeature & { properties: { name?: string } };
  it('each floor bottom up with its count and names', () => {
    expect(floorList([f('room', [1], 'B'), f('room', [0], 'A'), f('shop', [0, 1], 'C'), f('room', [-1])])).toEqual([
      { level: -1, count: 1, names: [] }, { level: 0, count: 2, names: ['A', 'C'] }, { level: 1, count: 2, names: ['B', 'C'] },
    ]);
  });
  it('entrances only where OSM has them (kind entrance, a point); the street\'s floor where no level is given', () => {
    expect(entrancesOf([f('entrance', [1], undefined, 'Point', [23.5, 46.7]), f('entrance', [], undefined, 'Point', [23.6, 46.7]), f('door', [0], undefined, 'Point', [1, 2]), f('room', [0])])).toEqual([
      { at: [23.5, 46.7], level: 1 }, { at: [23.6, 46.7], level: 0 },
    ]);
    expect(entrancesOf([f('room', [0])])).toEqual([]);
  });
});
