import { describe, expect, it } from 'vitest';
import { decisionNotesAt, decisionNotesOf, decisionSchedule, decisionSeconds, labelPlace, noteSeconds, wordCount, NOTE_MIN_SECONDS, WORDS_PER_SECOND, type DecisionNotesFx } from './decision-notes';

const fx: DecisionNotesFx = {
  from: 2, pause: 0.2, countHold: 2, count: { en: '{n} decisions, one a day', ro: '{n} decizii, câte una pe zi' },
  notes: [
    { day: 1, at: [23.58, 46.77], label: { en: 'a model, not surveyed trees', ro: null } },
    { day: 2, at: [23.59, 46.78], label: { en: 'contours under the routes', ro: 'curbele de nivel sub trasee, nu peste ele' } },
    { day: 3, at: [23.57, 46.79], label: { en: 'short', ro: 'scurt' } },
  ],
};

describe('the decision notes on the step\'s clock', () => {
  it('reads the fx only when it has notes and is not turned off', () => {
    expect(decisionNotesOf(undefined)).toBeNull();
    expect(decisionNotesOf({ decisionNotes: { notes: [] } })).toBeNull();
    expect(decisionNotesOf({ decisionNotes: { ...fx, enabled: false } })).toBeNull();
    expect(decisionNotesOf({ decisionNotes: fx })).toBe(fx);
  });
  it('gives each note 3 words a second for the longer of its two labels, never under the floor', () => {
    expect(wordCount('  a model,  not surveyed trees ')).toBe(5);
    expect(noteSeconds(fx.notes[0])).toBeCloseTo(5 / WORDS_PER_SECOND);
    expect(noteSeconds(fx.notes[1])).toBeCloseTo(8 / WORDS_PER_SECOND);
    expect(noteSeconds(fx.notes[2])).toBe(NOTE_MIN_SECONDS);
  });
  it('writes them one after another, a pause of paper between two, then holds the count', () => {
    const s = decisionSchedule(fx);
    expect(s[0].start).toBe(2);
    for (let i = 1; i < s.length; i++) expect(s[i].start).toBeCloseTo(s[i - 1].end + 0.2);
    expect(decisionSeconds(fx)).toBeCloseTo(s[2].end + 0.2 + 2);
  });
  it('shows one label at a time: the one before is gone when the next is written; the days\' marks stay', () => {
    const s = decisionSchedule(fx);
    for (let u = 0; u <= decisionSeconds(fx); u += 0.05) {
      const now = decisionNotesAt(fx, u, 'en');
      expect(now.notes.filter((n) => n.text && n.alpha > 0).length, `at ${u}`).toBeLessThanOrEqual(1);
      expect(now.notes.length).toBe(s.filter((x) => u >= x.start).length);
    }
    const end = decisionNotesAt(fx, decisionSeconds(fx), 'en');
    expect(end.notes.map((n) => [n.day, n.mark, n.text])).toEqual([[1, 1, ''], [2, 1, ''], [3, 1, '']]);
    expect(end.count).toEqual({ text: '3 decisions, one a day', alpha: 1 });
  });
  it('writes a label out with the pen, whole well before its reading time ends', () => {
    const s = decisionSchedule(fx)[0];
    expect(decisionNotesAt(fx, s.start, 'en').notes[0].text).toBe('');
    const mid = decisionNotesAt(fx, s.start + 0.2, 'en').notes[0];
    expect(mid.text.length).toBeGreaterThan(0);
    expect(mid.text.length).toBeLessThan(mid.full.length);
    expect(mid.full.startsWith(mid.text)).toBe(true);
    expect(decisionNotesAt(fx, s.start + 0.71, 'en').notes[0].text).toBe('a model, not surveyed trees');
  });
  it('a day with no label in a language shows its mark alone, and still counts', () => {
    const s = decisionSchedule(fx);
    const ro = decisionNotesAt(fx, s[0].start + 1, 'ro');
    expect(ro.notes[0]).toMatchObject({ day: 1, text: '', full: '', mark: 1 });
    expect(decisionNotesAt(fx, 99, 'ro').count?.text).toBe('3 decizii, câte una pe zi');
  });
  it('is a function of the clock alone (the same frame twice, in any order)', () => {
    const a = decisionNotesAt(fx, 4.37, 'en'); decisionNotesAt(fx, 1, 'en'); decisionNotesAt(fx, 9, 'ro');
    expect(decisionNotesAt(fx, 4.37, 'en')).toEqual(a);
  });
  it('under reduced motion nothing is written or faded: a label stands whole, then it is gone', () => {
    const s = decisionSchedule(fx);
    for (let u = 0; u <= decisionSeconds(fx); u += 0.05) {
      const now = decisionNotesAt(fx, u, 'en', true);
      for (const n of now.notes) { expect([0, 1]).toContain(n.alpha); expect(n.mark).toBe(1); expect(['', n.full]).toContain(n.text); }
      if (now.count) expect(now.count.alpha).toBe(1);
    }
    expect(decisionNotesAt(fx, s[0].start, 'en', true).notes[0].text).toBe('a model, not surveyed trees');
  });
  it('stands a label right of its dot, left when the right has no room, always inside the safe area', () => {
    const safe = { x: 100, y: 50, w: 800, h: 500 };
    expect(labelPlace([300, 300], 200, 40, safe)).toMatchObject({ x: 336, left: false });
    const l = labelPlace([850, 300], 200, 40, safe);
    expect(l.left).toBe(true); expect(l.x + 200).toBeLessThanOrEqual(850);
    const top = labelPlace([110, 52], 200, 40, safe);
    expect(top.y).toBeGreaterThanOrEqual(safe.y + 24);
    const wide = labelPlace([880, 540], 300, 40, safe);
    expect(wide.x).toBeGreaterThanOrEqual(safe.x); expect(wide.x + 300).toBeLessThanOrEqual(safe.x + safe.w); expect(wide.y).toBeLessThanOrEqual(safe.y + safe.h - 24);
  });
});
