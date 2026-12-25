// One dot per 100 residents, inside its cell, breathing between 0 and 1.
import { describe, expect, it } from 'vitest';
import { breathAt, densityDots } from './breathing-density';

describe('the density breathing', () => {
  const cell = (x: number, people: number) => ({ ring: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]], people });
  it('puts one dot per 100 residents inside its own cell, the same each time', () => {
    const d = densityDots([cell(0, 21453), cell(5, 40), cell(9, 0)], 100);
    expect(d).toHaveLength(215);
    for (const [x, y] of d.slice(0, 214)) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1); }
    expect(densityDots([cell(0, 21453)], 100)).toEqual(d.slice(0, 215));
  });
  it('breathes between 0 and 1', () => { for (let t = 0; t < 20; t += 0.7) { const b = breathAt(1200, t, 4.5); expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1); } });
});
