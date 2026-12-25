// The height fog's aerial perspective, its glow towards the Sun and its clear ring; off by
// default, so every fog drawn before is drawn the same.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { aerialAlpha, fogSlices, HEIGHT_FOG, sunGlow } from '../core/height-fog';
import { fogStack } from './fog-slices';
import { eyeOf } from './height-fog-layer';

describe('the aerial height fog (fx.fogHeight aerial / glow / clearNear)', () => {
  it('is off by default: the slices as before', () => {
    expect(HEIGHT_FOG.aerial).toBe(false); expect(HEIGHT_FOG.sunGlow).toBe(0); expect(HEIGHT_FOG.clearNear).toBe(0);
    const st = fogStack(HEIGHT_FOG, '#ffffff', 1000, 'z', 0);
    const mat = (st.group.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
    expect(mat.uniforms.uAerial.value).toBe(0); expect(mat.uniforms.uSunGlow.value).toBe(0); expect(mat.uniforms.uClear.value).toBe(0);
    st.dispose();
  });
  it('a slice seen straight down keeps its opacity; at a grazing angle it thickens towards the cap', () => {
    const a = fogSlices(HEIGHT_FOG)[0].alpha;
    expect(aerialAlpha(a, 1)).toBeCloseTo(a, 9);
    expect(aerialAlpha(a, 0.2)).toBeGreaterThan(aerialAlpha(a, 0.5));
    expect(aerialAlpha(a, 0)).toBeLessThanOrEqual(0.95);
    // Optical depth adds along the path: 1 - (1 - a)^(1/mu).
    expect(aerialAlpha(0.1, 0.5)).toBeCloseTo(1 - 0.9 ** 2, 9);
  });
  it('glows towards the Sun, none away from it', () => {
    expect(sunGlow(1, 0.8, 6)).toBeCloseTo(0.8, 9);
    expect(sunGlow(-0.5, 0.8, 6)).toBe(0);
    expect(sunGlow(0.9, 0.8, 6)).toBeGreaterThan(sunGlow(0.6, 0.8, 6));
    expect(sunGlow(0.5, 0, 6)).toBe(0);
  });
  it('the diorama (up y) never takes the map-only terms', () => {
    const st = fogStack({ ...HEIGHT_FOG, aerial: true, sunGlow: 1, clearNear: 300 }, '#ffffff', 1000, 'y', 0);
    const mat = (st.group.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
    expect(mat.uniforms.uAerial.value).toBe(0); expect(mat.uniforms.uSunGlow.value).toBe(0); expect(mat.uniforms.uClear.value).toBe(0);
    st.dispose();
  });
  it('finds the eye from the frame matrix and the layer origin', () => {
    const cam = new THREE.PerspectiveCamera(36, 1.6, 1, 100000);
    cam.position.set(120, -340, 260); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const vp = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    const e = eyeOf(vp.elements, new THREE.Matrix4())!;
    expect(e.x).toBeCloseTo(120, 3); expect(e.y).toBeCloseTo(-340, 3); expect(e.z).toBeCloseTo(260, 3);
    // Through an origin (the layer's metres scaled and moved), the eye comes back in the layer's units.
    const origin = new THREE.Matrix4().makeTranslation(10, 20, 0).multiply(new THREE.Matrix4().makeScale(2, -2, 2));
    const e2 = eyeOf(vp.clone().multiply(new THREE.Matrix4().copy(origin).invert()).elements, origin)!;
    expect(e2.x).toBeCloseTo(120, 3); expect(e2.z).toBeCloseTo(260, 3);
  });
});

describe('the aerial fog over the 3D layers', () => {
  it('only an aerial fog is moved over them; a plain one (the night) keeps its place', async () => {
    const { aerialFog } = await import('../map/realism');
    expect(aerialFog({ fx: { fogHeight: { enabled: true, aerial: true } } })).toBe(true);
    expect(aerialFog({ fx: { fogHeight: { enabled: true } } })).toBe(false);
    expect(aerialFog({ fx: { fogHeight: { enabled: false, aerial: true } } })).toBe(false);
    expect(aerialFog({})).toBe(false);
  });
});
