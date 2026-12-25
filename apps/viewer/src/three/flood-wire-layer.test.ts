import { describe, expect, it } from 'vitest';
import { prismEdges } from './flood-wire-layer';

describe('the reached buildings as a wireframe', () => {
  it('a square prism gives its roof outline, its foot and its four corners (12 edges)', () => {
    const e = prismEdges([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], 2, 5);
    expect(e.length).toBe(12 * 6);
    expect(e.slice(0, 6)).toEqual([0, 0, 5, 1, 0, 5]);
    expect(e.slice(12, 18)).toEqual([0, 0, 2, 0, 0, 5]);
  });
});

describe('the wireframe follows pitched roofs', () => {
  it('a gabled roof: a ridge along the long side and each corner to its nearer ridge end', async () => {
    const { roofEdges } = await import('./flood-wire-layer');
    const e = roofEdges([[0, 0], [10, 0], [10, 4], [0, 4], [0, 0]], 6, 9, 'gabled');
    expect(e.slice(0, 6)).toEqual([0, 2, 9, 10, 2, 9]);
    expect(e.length).toBe(6 + 4 * 6);
  });
  it('another roof: every corner to the apex over the centroid', async () => {
    const { roofEdges } = await import('./flood-wire-layer');
    const e = roofEdges([[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], 6, 8, 'hipped');
    expect(e.slice(0, 6)).toEqual([0, 0, 6, 2, 2, 8]);
  });
});
