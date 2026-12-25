import { describe, expect, it } from 'vitest';
import { chunks, cueAt, cuesOf, toSrt, toVtt } from './subtitles';
import type { Story } from './stories';

const story = (texts: string[], d = 6) => ({ id: 's', day: 1, place: 'p', theme: 't', modules: [], title: { ro: '', en: '' }, steps: texts.map((en) => ({ cam: [0, 0, 10, 0, 0], duration: d, text: { ro: en, en } })) }) as unknown as Story;

describe('the clip subtitles', () => {
  it('cuts a text into cues of at most two lines of 42 characters', () => {
    const text = 'Follow the current. The yellow wires are the power lines mapped in OpenStreetMap; the thicker, the higher the voltage.';
    const parts = chunks(text);
    for (const p of parts) {
      const lines = p.split('\n');
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const l of lines) expect(l.length).toBeLessThanOrEqual(42);
    }
    expect(parts.join(' ').replace(/\n/g, ' ')).toBe(text);
  });
  it('spreads the cues over each step, in order, inside its time', () => {
    const cues = cuesOf(story(['A short first step.', 'A second step that is a good deal longer than the first one, so it takes more than one cue.']), null, 'en');
    expect(cues[0].start).toBe(0);
    for (let i = 1; i < cues.length; i++) expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end);
    expect(cues.find((c) => c.text.startsWith('A second'))!.start).toBeCloseTo(6, 5);
    expect(cues[cues.length - 1].end).toBeLessThanOrEqual(12);
  });
  it('writes WebVTT and SubRip time stamps', () => {
    const cues = [{ start: 0, end: 2.5, text: 'One' }, { start: 61.25, end: 3725.004, text: 'Two' }];
    expect(toVtt(cues)).toBe('WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.500\nOne\n\n2\n00:01:01.250 --> 01:02:05.004\nTwo\n');
    expect(toSrt(cues)).toContain('00:01:01,250 --> 01:02:05,004');
  });
  it('finds the cue on screen at a time, none in the gap between two', () => {
    const cues = [{ start: 0, end: 1.9, text: 'a' }, { start: 2, end: 4, text: 'b' }];
    expect(cueAt(cues, 0.5)?.text).toBe('a');
    expect(cueAt(cues, 1.95)).toBeNull();
    expect(cueAt(cues, 3)?.text).toBe('b');
    expect(cueAt(cues, 4)).toBeNull();
  });
});

// "estimated from satellite." alone on screen; the cues and the ending too fast to read.
import { readableStory, readingSeconds } from './subtitles';
describe('cues cut at sentences, each long enough to read', () => {
  it('keeps a short sentence whole and two short sentences together', () => {
    expect(chunks('Clear: mapped by people. Faint: estimated from satellite.')).toEqual(['Clear: mapped by people. Faint: estimated\nfrom satellite.']);
    expect(chunks('Sharp: mapped by people. Faint: estimated from satellite. And a third sentence that is rather long here.').every((c) => /[.!?]$/.test(c))).toBe(true);
  });
  it('cuts a sentence too long for two lines at a comma or a colon, not inside a short clause', () => {
    const t = 'Upper West Side, the streets by Central Park: the street trees one after another, and in the park only a hundred and seventy of them.';
    for (const c of chunks(t)) { expect(c.split('\n').length).toBeLessThanOrEqual(2); expect(/[,:;.]$/.test(c) || c === chunks(t).at(-1)).toBe(true); }
    expect(chunks(t).join(' ').replace(/\n/g, ' ')).toBe(t);
  });
  it('gives the card 1.5 s plus 15 characters a second for everything it shows, and lengthens a step that is too short', () => {
    expect(readingSeconds('The map grows the way people make it.')).toBeCloseTo(1.5 + 37 / 15, 5);
    // The title, the text and the key line are read together (one 1.5 s, the spaces between them counted).
    expect(readingSeconds('Title', 'Text of it.', 'Key line.')).toBeCloseTo(1.5 + 'Title Text of it. Key line.'.length / 15, 5);
    expect(readingSeconds(undefined, 'Text', undefined)).toBeCloseTo(1.5 + 4 / 15, 5);
    // A number to fill counts as six characters, a mark [1] as " (1)".
    expect(readingSeconds('{trees.count} trees')).toBeCloseTo(1.5 + '000000 trees'.length / 15, 5);
    expect(readingSeconds('See[1]')).toBeCloseTo(1.5 + 'See (1)'.length / 15, 5);
    const long = 'A sentence long enough to need more than two seconds on screen to be read.';
    const step = (duration: number) => ({ cam: [0, 0, 10, 0, 0], duration, title: { ro: 'Titlu', en: 'A title' }, text: { ro: 'Scurt.', en: long }, sub: { ro: 'Cheia.', en: 'The key line of the step.' } });
    const mk = (duration: number) => ({ id: 's', day: 1, place: 'p', theme: 't', modules: [], title: { ro: '', en: '' }, steps: [step(duration)] }) as unknown as Story;
    const s = readableStory(mk(2));
    expect(s.steps[0].duration).toBeGreaterThanOrEqual(readingSeconds('A title', long, 'The key line of the step.'));
    // The sub and the title count: without them the step would be shorter.
    expect(s.steps[0].duration).toBeGreaterThan(readingSeconds(long));
    // A step already long enough is left as it is (same object).
    const ok = mk(60);
    expect(readableStory(ok)).toBe(ok);
  });
});
