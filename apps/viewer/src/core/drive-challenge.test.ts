import { describe, expect, it } from 'vitest';
import { stepRace, towards, type Race } from './drive-challenge';

describe('the driving challenge', () => {
  it('starts on the first move, stops inside the finish gate, keeps the time', () => {
    let r: Race = { phase: 'ready' };
    r = stepRace(r, 0, 1500, 0);
    expect(r.phase).toBe('ready');
    r = stepRace(r, 3, 1500, 2);
    expect(r).toEqual({ phase: 'running', t0: 2 });
    r = stepRace(r, 10, 200, 60);
    expect(r.phase).toBe('running');
    r = stepRace(r, 8, 20, 95.5);
    expect(r).toEqual({ phase: 'done', seconds: 93.5 });
    expect(stepRace(r, 8, 500, 120)).toEqual(r);
  });

  it('says how far and which way', () => {
    expect(towards(0, 1200, 'en')).toBe('1.2 km N');
    expect(towards(300, -300, 'ro')).toBe('424 m SE');
  });
});
