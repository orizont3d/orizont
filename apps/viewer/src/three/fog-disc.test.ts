// The height fog inside the glass dome's disc is a cylinder, every fragment past its radius discarded (no slice drawn
// over the sky or the globe's stand); without a disc the slices are the square as before.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HEIGHT_FOG } from '../core/height-fog';
import { FRAG, fogStack } from './fog-slices';

describe('the height fog clipped to the disc', () => {
  it('discards past the radius in the shader when the disc is on', () => {
    expect(FRAG).toMatch(/if \(uDisc > 0\.5\) \{ if \(rr > uRadius\) discard;/);
  });
  it('a disc stack is circles of the radius with uDisc on; none: squares with uDisc off', () => {
    const on = fogStack({ ...HEIGHT_FOG, enabled: true }, '#ffffff', 300, 'z', 0, undefined, true);
    const m = on.group.children[0] as THREE.Mesh;
    expect(m.geometry).toBeInstanceOf(THREE.CircleGeometry);
    expect((m.geometry as THREE.CircleGeometry).parameters.radius).toBe(300);
    expect((m.material as THREE.ShaderMaterial).uniforms.uDisc.value).toBe(1);
    on.dispose();
    const off = fogStack({ ...HEIGHT_FOG, enabled: true }, '#ffffff', 1000, 'z', 0);
    const n = off.group.children[0] as THREE.Mesh;
    expect(n.geometry).toBeInstanceOf(THREE.PlaneGeometry);
    expect((n.material as THREE.ShaderMaterial).uniforms.uDisc.value).toBe(0);
    off.dispose();
  });
});
