import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { upright } from '../../core/splats';
import { ecefToLocal, isGeoreferenced, splatMatrix, uprightMatrix } from './placement';

describe('uprightMatrix', () => {
  it('is core/splats.ts upright as a matrix, for every axis', () => {
    const p: [number, number, number] = [1.5, -2, 3.25];
    for (const up of ['z', 'y', '-y'] as const) {
      const v = new Vector3(...p).applyMatrix4(uprightMatrix(up));
      upright(up, p).forEach((x, i) => expect(v.getComponent(i)).toBeCloseTo(x, 9));
    }
  });
});

describe('splatMatrix', () => {
  it('stands the capture at its anchor, turned by its heading (clockwise from north), scaled, offset', () => {
    const m = splatMatrix({ up: 'z', heading: 90, scale: 2, offset: [1, 2, 3] }, [100, 200, 0]);
    const v = new Vector3(0, 1, 0).applyMatrix4(m);
    expect(v.x).toBeCloseTo(103, 6);
    expect(v.y).toBeCloseTo(202, 6);
    expect(v.z).toBeCloseTo(3, 6);
  });
  it('defaults: y down (the trainers), no turn, scale 1', () => {
    const v = new Vector3(0, -1, 0).applyMatrix4(splatMatrix(undefined, [0, 0, 0]));
    expect(v.z).toBeCloseTo(1, 6);
  });
});

describe('ecefToLocal', () => {
  it('sends the ENU frame\'s origin to the anchor and keeps its axes east, north, up', () => {
    const enu = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(6378137, 0, 0);
    const m = ecefToLocal(enu, [10, 20, 5]);
    new Vector3(6378137, 0, 0).applyMatrix4(m).toArray().forEach((x, i) => expect(x).toBeCloseTo([10, 20, 5][i], 6));
    const up = new Vector3(6378137 + 7, 0, 0).applyMatrix4(m);
    expect(up.z).toBeCloseTo(12, 6);
  });
  it('tells a georeferenced set from one in its own meters', () => {
    expect(isGeoreferenced(new Vector3(4.0e6, 1.8e6, 4.6e6))).toBe(true);
    expect(isGeoreferenced(new Vector3(10, 20, 30))).toBe(false);
  });
});
