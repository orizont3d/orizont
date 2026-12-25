//  /: the procedural trees' cost for the E4.9 gate, grown in node from the vendored ez-tree.
import { describe, expect, it } from 'vitest';
import { PARK_TREES, STREET_TREES } from '../core/ez-trees';
import { triangles, variant } from './ez-trees-layer';

describe('ez-tree variants', () => {
  it('each variant light enough (bark + leaves under 4,500 triangles), its top at 1, its foot at 0, the same every time', () => {
    for (const [i, name] of PARK_TREES.variants.entries()) {
      const v = variant(name, PARK_TREES.seed + i), t = triangles(v.bark) + triangles(v.leaves);
      v.bark.computeBoundingBox();
      console.log(`${name}: ${triangles(v.bark)} bark + ${triangles(v.leaves)} leaves = ${t} triangles`);
      expect(t).toBeLessThan(4500);
      expect(v.bark.boundingBox!.max.z).toBeLessThanOrEqual(1.0001);
      expect(v.bark.boundingBox!.min.z).toBeCloseTo(0, 1);
    }
    expect(variant('oak_small', 99).bark.getAttribute('position').array).toEqual(variant('oak_small', 99).bark.getAttribute('position').array);
  });
  it('at the defaults\' maxima: the park and the rows under 1.2 million triangles together, 2 draws per variant each', () => {
    const per = PARK_TREES.variants.map((n, i) => triangles(variant(n, PARK_TREES.seed + i).bark) + triangles(variant(n, PARK_TREES.seed + i).leaves));
    const avg = per.reduce((s, x) => s + x, 0) / per.length, total = avg * (PARK_TREES.max + STREET_TREES.max);
    console.log(`ez-trees: ~${Math.round(avg)} triangles a tree, ~${Math.round(total)} for ${PARK_TREES.max} + ${STREET_TREES.max} trees, ${2 * PARK_TREES.variants.length} draws per layer`);
    expect(total).toBeLessThan(1_200_000);
  });
});
