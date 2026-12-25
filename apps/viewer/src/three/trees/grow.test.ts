// F13: the same geometry grown here or in the worker (the arrays survive a structured clone, as postMessage does);
// without a Worker nothing happens and the layer grows them itself.
import { describe, expect, it } from 'vitest';
import { growArrays, toGeometry, transferables } from './grow';
import { growVariants } from './grow-async';
import { adoptVariant, hasVariant, variant } from '../ez-trees-layer';

describe('growArrays', () => {
  it('the worker path (clone, rebuild) gives the sync path geometry, attribute by attribute', () => {
    const t0 = performance.now(), a = growArrays('ash_small', 31), ms = performance.now() - t0;
    const sync = variant('ash_small', 31), cloned = structuredClone(a), g = toGeometry(cloned.bark), l = toGeometry(cloned.leaves);
    for (const k of ['position', 'normal', 'uv']) expect(g.getAttribute(k).array).toEqual(sync.bark.getAttribute(k).array);
    expect(g.index!.array).toEqual(sync.bark.index!.array);
    expect(l.getAttribute('position').array).toEqual(sync.leaves.getAttribute('position').array);
    expect(Math.max(g.boundingBox!.max.z, l.boundingBox!.max.z)).toBeCloseTo(1, 5);
    console.log(`grow: one variant in ${ms.toFixed(1)} ms on this CPU (node), ${transferables(a).length} buffers transferred, ${transferables(a).reduce((s, b) => s + b.byteLength, 0)} bytes; the main thread spends that only without a worker`);
  });
  it('adopted variants are found by the layer (no second growth); no Worker: 0 from the worker', async () => {
    expect(hasVariant('oak_medium', 77)).toBe(false);
    adoptVariant('oak_medium', 77, growArrays('oak_medium', 77));
    expect(hasVariant('oak_medium', 77)).toBe(true);
    expect(await growVariants([{ name: 'oak_small', seed: 78 }])).toBe(0);
  });
});
