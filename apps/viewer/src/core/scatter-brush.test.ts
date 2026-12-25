// Common scales from zero, hover by nearest point, brush by rectangle, keyboard by x order.
import { describe, expect, it } from 'vitest';
import { brush, nearest, scatter, step } from './scatter-brush';

const s = scatter([{ id: 'a', name: 'A', x: 10, y: 5 }, { id: 'b', name: 'B', x: 20, y: 20 }, { id: 'c', name: 'C', x: 5, y: 10 }, { id: 'd', name: 'D', x: null, y: 3 }, { id: 'e', name: 'E', x: 2, y: NaN }]);
describe('the linked scatterplot', () => {
  it('points on scales from zero; units missing a measure are counted, not drawn', () => {
    expect(s.points.length).toBe(3);
    expect(s.missing).toBe(2);
    expect(s.xMax).toBe(20); expect(s.yMax).toBe(20);
    expect(s.points.find((p) => p.id === 'a')).toMatchObject({ px: 0.5, py: 0.25 });
  });
  it('hover: the nearest point within the radius, else nothing', () => {
    expect(nearest(s, 0.52, 0.27)?.id).toBe('a');
    expect(nearest(s, 0.9, 0.1)).toBeNull();
  });
  it('brush: the ids inside the rectangle, corners in any order', () => {
    expect(brush(s, [0.6, 1.1], [0.2, 0.2])).toEqual(['a', 'c']);
    expect(brush(s, [0, 0], [0.1, 0.1])).toEqual([]);
  });
  it('keyboard: next and previous in x order, stopping at the ends, the first from nothing', () => {
    expect(step(s, null, 1)?.id).toBe('c');
    expect(step(s, 'c', 1)?.id).toBe('a');
    expect(step(s, 'b', 1)?.id).toBe('b');
    expect(step(s, 'c', -1)?.id).toBe('c');
    expect(step(s, null, -1)?.id).toBe('b');
    expect(step(scatter([]), null, 1)).toBeNull();
  });
});
