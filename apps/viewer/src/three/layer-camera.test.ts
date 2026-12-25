import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CustomRenderMethodInput } from 'maplibre-gl';
import { setLayerCamera } from './layer-camera';

describe("a Three layer's camera", () => {
  it('writes the frame matrix in place, the same as before', () => {
    const main = new Float64Array(16).map((_, i) => (i % 5 === 0 ? 2 : i / 10));
    const args = { defaultProjectionData: { mainMatrix: main } } as unknown as CustomRenderMethodInput;
    const origin = new THREE.Matrix4().makeTranslation(1, 2, 3);
    const cam = new THREE.Camera();
    const a = setLayerCamera(cam, args, origin), b = setLayerCamera(cam, args, origin);
    expect(a).toBe(b);
    expect(a.elements).toEqual(new THREE.Matrix4().fromArray(Array.from(main)).multiply(origin).elements);
    expect(cam.projectionMatrix.elements).toEqual(a.elements);
  });
});
