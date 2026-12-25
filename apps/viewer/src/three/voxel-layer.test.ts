import { describe, expect, it } from 'vitest';
import { COLUMN_TRIANGLES, VOXEL_KINDS } from '../core/voxels';
import { VOXEL_FRAG, VOXEL_VERT, boxTemplate } from './voxel-layer';

describe('the voxel layer', () => {
  it('draws a column as a box without its bottom: five faces, ten triangles', () => {
    const g = boxTemplate(), pos = g.getAttribute('position'), nrm = g.getAttribute('normal');
    expect(g.getIndex()!.count / 3).toBe(COLUMN_TRIANGLES);
    expect(pos.count).toBe(20);
    for (let i = 0; i < pos.count; i += 1) {
      for (const v of [pos.getX(i), pos.getY(i), pos.getZ(i)]) expect(v === 0 || v === 1).toBe(true);
      expect(nrm.getZ(i)).toBeGreaterThanOrEqual(0);
    }
    // The top face is the one at z = 1 with the normal up.
    expect([0, 1, 2, 3].every((i) => pos.getZ(i) === 1 && nrm.getZ(i) === 1)).toBe(true);
    g.dispose();
  });
  it('has no clock in its shaders: a frame depends on the camera and the data only', () => {
    for (const src of [VOXEL_VERT, VOXEL_FRAG]) expect(src).not.toMatch(/uTime|time|random|noise/i);
    expect(VOXEL_VERT).toMatch(/attribute vec4 aI;/);
  });
  it('keeps the top face in the material\'s own color and hatches only the unknown', () => {
    expect(VOXEL_FRAG).toMatch(/vec3 c = top \? uColor : uColor \* /);
    expect(VOXEL_FRAG).toMatch(/uHatch \* stripe/);
    expect(VOXEL_KINDS.length).toBe(6);
  });
});
