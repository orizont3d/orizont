import { describe, expect, it } from 'vitest';
import { wrapWords } from './draw-cards';

// 10 px a character stands in for the canvas's measure.
const g = { measureText: (s: string) => ({ width: s.length * 10 }) } as unknown as CanvasRenderingContext2D;

describe('wrapWords', () => {
  it('fills each line up to the width', () => expect(wrapWords(g, 'the lit windows of a city', 100)).toEqual(['the lit', 'windows of', 'a city']));
  it('a word wider than the line keeps a line of its own', () => expect(wrapWords(g, 'a Floresti b', 50)).toEqual(['a', 'Floresti', 'b']));
  it('one line when it fits', () => expect(wrapWords(g, 'Cluj', 100)).toEqual(['Cluj']));
});
