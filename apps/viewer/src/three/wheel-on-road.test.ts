// The two
// causes, measured. 1. The street surface stands SURFACE_LIFT over the ground (and follows it across) while the machine
// stood on the raw ground: now it stands on the drawn carriageway's own height (surfaceHeight). 2. In a bank the wide
// tyres rolled onto their shoulders below the road: now it stands up by tyreLift. The tyre's lowest point is on the road.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildStreetSurface, SURFACE_LIFT, surfaceHeight, surfaceIndex } from '../core/street-surface';
import { tyreLift } from '../core/cirrus';
import { buildCirrus } from './cirrus-bike';

const RAD = Math.PI / 180;

describe('the wheel on the asphalt', () => {
  it('reads the drawn carriageway\'s height under a point: the ground plus the lift, across the slope; null off the asphalt', () => {
    // A street 7 m wide, 60 m north, the ground rising 1 m along it and 0.4 m higher at its left edge (+x is right).
    const line = { coords: [[0, 0], [0, 30], [0, 60]] as [number, number][], z: [100, 100.5, 101], zSide: [[100.4, 100], [100.9, 100.5], [101.4, 101]] as [number, number][], width: 7, footway: 1.75, marks: 0, seed: 0 };
    const idx = surfaceIndex(buildStreetSurface([line]).road.positions);
    // The drawn carriageway is linear across between its two edges: the left edge (x = -3.5, left of a line heading
    // north) 0.4 x 3.5 / (3.5 + 1.75) over the centre's ground, the right edge on it; both rise with the ground along.
    const drawn = (x: number, y: number) => 100 + y / 60 + SURFACE_LIFT + (0.4 * (3.5 / 5.25) * (3.5 - x)) / 7;
    for (const [x, y] of [[0, 15], [-2, 15], [1.31, 45], [3.4, 59]]) expect(surfaceHeight(idx, x, y)!).toBeCloseTo(drawn(x, y), 5);
    expect(surfaceHeight(idx, 5, 15)).toBeNull(); // on the footway, not the carriageway
    expect(surfaceHeight(idx, 0, 80)).toBeNull();
    // What the machine stood on before: the raw ground, at least SURFACE_LIFT (12 cm, a third of the wheel) under the
    // asphalt, more on a cross slope (here 25 cm on the axis).
    expect(surfaceHeight(idx, 0, 15)! - 100.25).toBeGreaterThanOrEqual(SURFACE_LIFT);
  });

  it('Cirrus\'s tyres touch the road and do not go into it, upright and banked either way (the lift is zero upright)', () => {
    expect(tyreLift(0)).toBeCloseTo(0, 9);
    const bike = buildCirrus();
    const tyres = bike.wheels.map((w) => w.children[0] as THREE.Mesh);
    const lowest = (roll: number, lift: number) => {
      bike.group.position.set(0, 0, lift);
      bike.group.rotation.set(0, roll * RAD, -37 * RAD, 'ZXY');
      bike.setDistance(12.3);
      bike.group.updateMatrixWorld(true);
      let low = Infinity;
      const v = new THREE.Vector3();
      for (const m of tyres) {
        const g = m.geometry, pos = g.attributes.position, index = g.index!, grp = g.groups[0];
        for (let k = grp.start; k < grp.start + grp.count; k++) { v.fromBufferAttribute(pos, index.getX(k)).applyMatrix4(m.matrixWorld); low = Math.min(low, v.z); }
      }
      return low;
    };
    for (const roll of [0, 6, -12, 20, -20]) {
      const low = lowest(roll, tyreLift(roll));
      expect(low).toBeGreaterThan(-0.003); // not in the road (a vertex ring's facets: a few mm)
      expect(low).toBeLessThan(0.006); // and on it, not floating
    }
    // Without the lift, a 20 degree bank put the shoulder centimetres into the asphalt.
    expect(lowest(20, 0)).toBeLessThan(-0.015);
  });
});
