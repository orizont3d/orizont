// Their geometry's cost for the E4.9 gate (draw calls, triangles), built in node.
import { describe, expect, it } from 'vitest';
import { liftStructure } from './car-lift-layer';
import { flyingCarGeometry } from './flying-car-model';
import { LIGHTS, lightPoints, supertreeGeometry } from './supertrees-layer';
import { SUPERTREES } from '../core/supertrees';
import { CAR_LIFT } from '../core/car-lift';
import type { BufferGeometry } from 'three';

const tri = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe('the cost of the geometry', () => {
  // the door and the beam replaced by the landing pad and the car lift, the car the W5
  // hull (2,528 triangles, shared with the flying cars): the budget was 2,000 for the beam's whole set with a box car,
  // now 4,000 for the structure plus the hull, in 2 draws (5 before).
  it('2 draws, the structure and the W5 hull under 4,000 triangles', () => {
    const parts = [liftStructure(CAR_LIFT.pad, CAR_LIFT.depth), flyingCarGeometry()];
    const total = parts.reduce((s, g) => s + tri(g), 0);
    console.log(`car lift: ${parts.map(tri).join(' + ')} = ${total} triangles`);
    expect(total).toBeLessThan(4000);
  });
  it('One tree under 1,500 triangles, its lights as one Points', () => {
    const per = tri(supertreeGeometry(SUPERTREES));
    console.log(`supertree: ${per} triangles per tree, ${LIGHTS} lights per tree`);
    expect(per).toBeLessThan(1500);
    expect(lightPoints().length).toBe(LIGHTS);
  });
});
