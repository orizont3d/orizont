// The quiz on the clip clock: a synthetic story, so the rules hold whatever story uses it.
import { describe, expect, it } from 'vitest';
import { kmText, legLine, metres, quizAt } from './quiz-clip';

const A: [number, number] = [23.5896, 46.7700], B: [number, number] = [23.5959, 46.7681], C: [number, number] = [23.5975, 46.7701];
const names = [{ en: 'One', ro: 'Unu' }, { en: 'Two', ro: 'Doi' }, { en: 'Three', ro: 'Trei' }];
const round = (r: number, at: [number, number], next?: [number, number]) => ({
  duration: 5, fx: {
    quiz: { round: r, of: 3, options: { en: ['a', 'b', 'c'], ro: ['a', 'b', 'c'] }, answer: 1, at, ...(next ? { next, walk: { line: [at, [at[0], next[1]], next], m: 400, min: 5 } } : {}), name: names[r - 1], text: { en: 'A line.', ro: 'O linie.' },
      nearby: [{ kind: 'park', label: { en: 'Park', ro: 'Parc' }, name: null, m: 100, min: 1 }] },
    quizMap: { stops: [A, B, C], names },
  },
});
const s = { steps: [{ duration: 3, fx: { quizHook: { of: 3 } } }, round(1, A, B), round(2, B, C), round(3, C), { duration: 6, fx: { quizResults: { title: { en: 'R', ro: 'R' }, stops: [{ name: names[0], at: A }, { name: names[1], at: B }, { name: names[2], at: C }], legsM: [400, 300] } } }] };
const startOf = (i: number) => s.steps.slice(0, i).reduce((a, x) => a + x.duration, 0);

describe('the quiz on the clip clock', () => {
  it('the hook is a ready HUD with nothing found', () => {
    const q = quizAt(s as never, 0.5, 'en')!;
    expect(q.kind).toBe('hook'); expect(q.found).toBe(0); expect(q.of).toBe(3);
  });
  it('each round lights the right answer only after the reveal, and counts it found then', () => {
    for (let r = 0; r < 3; r++) {
      const t0 = startOf(1 + r), before = quizAt(s as never, t0 + 1, 'en')!, after = quizAt(s as never, t0 + 4.5, 'en')!;
      expect(before.revealed).toBe(0); expect(before.found).toBe(r);
      expect(after.revealed).toBe(1); expect(after.found).toBe(r + 1);
    }
  });
  it('the next stop is the walked route\'s metres, the last round has none', () => {
    const q = quizAt(s as never, startOf(1) + 4.5, 'en')!;
    expect(q.nextKm).toBeCloseTo(0.4, 6); expect(q.routed).toBe(true); expect(q.walkMin).toBe(5);
    expect(quizAt(s as never, startOf(3) + 4.5, 'en')!.nextKm).toBeNull();
  });
  it('the list names a stop only once found, the nearby shows after the reveal', () => {
    const before = quizAt(s as never, startOf(2) + 1, 'en')!, after = quizAt(s as never, startOf(2) + 4.5, 'en')!;
    expect(before.list![1].label).toBe('Riddle 2'); expect(after.list![1].label).toBe('Two');
    expect(before.nearby).toBeUndefined(); expect(after.nearby!.length).toBe(1);
  });
  it('the results light each stop in turn, the total the legs walked', () => {
    const t0 = startOf(4), seen = new Set<number>();
    for (let u = 2; u < 6; u += 0.1) { const h = quizAt(s as never, t0 + u, 'en')!.hi; if (h != null) seen.add(h); }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(quizAt(s as never, t0 + 3, 'en')!.totalKm).toBeCloseTo(0.7, 6);
  });
  it('the leg drawn along the route: its start, half way, the whole line', () => {
    const line: [number, number][] = [A, [A[0], B[1]], B];
    expect(legLine(A, B, 0, line)[0]).toEqual(A);
    expect(legLine(A, B, 1, line).at(-1)).toEqual(B);
    const half = legLine(A, B, 0.5, line), total = metres(A, [A[0], B[1]]) + metres([A[0], B[1]], B);
    const walked = half.slice(1).reduce((a, p, i) => a + metres(half[i], p), 0);
    expect(walked / total).toBeCloseTo(0.5, 2);
  });
  it('metres and km text', () => {
    expect(metres([23.6, 46.77], [23.6, 46.78])).toBeCloseTo(1112, -1);
    expect(kmText(1.25, 'ro')).toBe('1,3 km'); expect(kmText(1.25, 'en')).toBe('1.3 km');
  });
});
