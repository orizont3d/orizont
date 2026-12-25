import { describe, expect, it } from 'vitest';
import { FILM_GRADE_GLSL, filmGradeOf, gradeLinear, peakLimit } from './film-grade';
import { GRADE } from './grade';

const luma = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('the film grade (export only)', () => {
  it('changes nothing with no grade set', () => {
    const p = filmGradeOf({ ...GRADE });
    const c = gradeLinear([0.3, 0.2, 0.1], p);
    [0.3, 0.2, 0.1].forEach((v, i) => expect(c[i]).toBeCloseTo(v, 9));
  });
  it('pivots the contrast on middle grey without moving the hue', () => {
    const p = { ...filmGradeOf({ ...GRADE, lut: 'cool-steel' }), vibrance: 0, shadow: [1, 1, 1] as [number, number, number], highlight: [1, 1, 1] as [number, number, number] };
    const grey = gradeLinear([0.18, 0.18, 0.18], p);
    expect(grey[0]).toBeCloseTo(0.18, 9);
    const c = gradeLinear([0.6, 0.3, 0.15], p);
    expect(c[0] / c[1]).toBeCloseTo(2, 9);
    expect(luma(c)).toBeGreaterThan(luma([0.6, 0.3, 0.15]));
  });
  it('limits a bright colour whole, keeping its hue', () => {
    const c = peakLimit([4, 2, 1]);
    expect(c).toEqual([1, 0.5, 0.25]);
    expect(peakLimit([0.5, 0.2, 0.1])).toEqual([0.5, 0.2, 0.1]);
  });
  it('keeps the black black under the split tone', () => {
    expect(gradeLinear([0, 0, 0], filmGradeOf({ ...GRADE, lut: 'warm-film' }))[2]).toBeCloseTo(0, 6);
  });
  it('matches the GLSL it twins', () => {
    expect(FILM_GRADE_GLSL).toContain('pow(max(luma, 1e-4) / 0.18, uContrast - 1.0)');
    expect(FILM_GRADE_GLSL).toContain('(1.0 + uVibrance * (1.0 - min(1.0, sat)))');
  });
});
