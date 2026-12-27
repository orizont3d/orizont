// The stressed words of a frame's text: `[[word]]`, `[[!19]]`, `[[=Cluj-Napoca]]`.
import { describe, expect, it } from 'vitest';
import { hasMarks, splitMarks, stripMarks, warmMarksIn } from './text-marks';

describe('text marks', () => {
  it('cuts a text into plain and marked runs, with the kind of each mark', () => {
    expect(splitMarks('the [[green]] park, [[!19]] trees in [[=Cluj-Napoca]]')).toEqual([
      { t: 'the ', mark: false }, { t: 'green', mark: true }, { t: ' park, ', mark: false }, { t: '19', mark: true, kind: '!' },
      { t: ' trees in ', mark: false }, { t: 'Cluj-Napoca', mark: true, kind: '=' },
    ]);
    expect(stripMarks('the [[green]] park, [[!19]] trees')).toBe('the green park, 19 trees');
    expect(hasMarks('a [[b]] c')).toBe(true);
    expect(hasMarks('a [[]] c [b]')).toBe(false);
    expect(warmMarksIn(['[[!1]] and [[=a]]', '[[b]]'])).toBe(2);
  });

  it('stays fast on a long text of open brackets with no mark in it', () => {
    for (const text of ['[['.repeat(50_000), '[[\\'.repeat(50_000), `[[${'a'.repeat(100_000)}`]) {
      const t0 = performance.now();
      expect(hasMarks(text)).toBe(false);
      expect(stripMarks(text)).toBe(text);
      expect(splitMarks(text)).toEqual([{ t: text, mark: false }]);
      expect(warmMarksIn([text])).toBe(0);
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});
