import { describe, expect, it } from 'vitest';
import { queuePieces } from './story-fx';
import { queueShare } from '../map/node-click';

describe('the queue on its arm', () => {
  it('cuts the line into equal pieces from its start, p the share at each far end', () => {
    const ps = queuePieces([[0, 0], [0.001, 0], [0.002, 0]], 4);
    expect(ps.map((p) => p.p)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(ps[0].coords[0]).toEqual([0, 0]);
    expect(ps[3].coords.at(-1)![0]).toBeCloseTo(0.002);
    expect(ps[1].coords).toContainEqual([0.001, 0]);
  });
  it('grows from 0.6 s over 3 s, whole under reduced motion', () => {
    expect(queueShare(0)).toBe(0);
    expect(queueShare(3.6)).toBe(1);
    expect(queueShare(null)).toBe(1);
  });
});
