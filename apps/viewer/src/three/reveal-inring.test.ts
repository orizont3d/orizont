import { describe, expect, it } from 'vitest';
import { inRing } from './reveal-layer';

describe('a point in a GHSL cell', () => {
  const cell: [number, number][] = [[23.58, 46.76], [23.59, 46.76], [23.59, 46.77], [23.58, 46.77], [23.58, 46.76]];
  it('finds the cell a building stands in, and not the next one', () => {
    expect(inRing(23.585, 46.765, cell)).toBe(true);
    expect(inRing(23.595, 46.765, cell)).toBe(false);
  });
});
