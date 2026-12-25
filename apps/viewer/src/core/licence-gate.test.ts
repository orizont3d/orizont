// A step on a source whose licence is unconfirmed plays its fallback (core/licence-gate.ts).
import { describe, expect, it } from 'vitest';
import { gateStory, unconfirmedOf } from './licence-gate';
import type { Story } from './stories';
import type { Place } from './types';

const place = (unconfirmed: boolean) => ({ sources: { departures: { kind: 'json', url: 'd.json', unconfirmed }, transit: { kind: 'pmtiles', url: 't.pmtiles' } } }) as unknown as Place;
const T = (en: string) => ({ en, ro: en });
const story = {
  id: 's', day: 2, challenge: 'Lines', place: 'p', title: T('t'), objective: T('o'), theme: 'noapte', modules: ['transport'],
  steps: [
    { cam: [0, 0, 12, 0, 0], duration: 5, text: T('lines'), short: [{ text: T('lines'), at: 0.5 }] },
    { cam: [0, 0, 12, 0, 0], duration: 6, text: T('pulses'), t2: '2026-11-02T09:00', fx: { pulses: { enabled: true } }, needs: ['departures'], fallback: { t2: null, fx: { pulses: { enabled: false } }, text: T('still') } },
    { cam: [0, 0, 12, 0, 0], duration: 4, text: T('3:30'), needs: ['departures'], fallback: { clip: false } },
  ],
  cuts: { tiktok: [{ step: 0, duration: 4 }, { step: 1, duration: 5, short: [{ text: T('pulses'), at: 1 }], fallback: { short: [{ text: T('still'), at: 1 }] } }, { step: 2, duration: 3 }] },
} as unknown as Story;

describe('the licence gate', () => {
  it('names the sources that are missing or unconfirmed', () => {
    expect(unconfirmedOf(['departures'], place(true))).toEqual(['departures']);
    expect(unconfirmedOf(['departures', 'transit'], place(false))).toEqual([]);
    expect(unconfirmedOf(['segments'], place(false))).toEqual(['segments']);
    expect(unconfirmedOf(undefined, place(true))).toEqual([]);
  });

  it('unconfirmed: the fallback over the step (a null takes a field out), the steps left out leave the cuts too', () => {
    const s = gateStory(story, place(true));
    expect(s.steps[1]).toMatchObject({ text: T('still'), fx: { pulses: { enabled: false } } });
    expect(s.steps[1].t2).toBeUndefined();
    expect('needs' in s.steps[1] || 'fallback' in s.steps[1]).toBe(false);
    expect(s.steps[2].clip).toBe(false);
    expect(s.cuts!.tiktok!.map((c) => c.step)).toEqual([0, 1]);
    expect(s.cuts!.tiktok![1].short![0].text.en).toBe('still');
  });

  it('confirmed, or previewed: the steps as written', () => {
    for (const s of [gateStory(story, place(false)), gateStory(story, place(true), true)]) {
      expect(s.steps[1]).toMatchObject({ text: T('pulses'), t2: '2026-11-02T09:00', fx: { pulses: { enabled: true } } });
      expect(s.steps[2].clip).toBeUndefined();
      expect(s.cuts!.tiktok!.map((c) => c.step)).toEqual([0, 1, 2]);
      expect(s.cuts!.tiktok![1].short![0].text.en).toBe('pulses');
    }
    // A story with no step on a licence comes back as it is.
    const plain = { ...story, steps: [story.steps[0]] } as Story;
    expect(gateStory(plain, place(true))).toBe(plain);
  });
});
