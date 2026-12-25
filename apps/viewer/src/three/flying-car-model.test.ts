// The flying car, one smooth hull for every car. Built in node.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLYING_CAR_LOOK as K, carEmissive, carLightsOn, carSection, carStations } from '../core/flying-cars';
import { bloomsAt, luminance } from '../core/cirrus';
import { buildFlyingCars, flyingCarGeometry } from './flying-car-model';
import { BLOOM_LAYER } from './bloom-layer';

describe('The flying car', () => {
  it('one hull of 1,500..3,000 triangles; two instanced meshes per layer (four before), one material each', () => {
    const g = flyingCarGeometry();
    const tri = g.index!.count / 3;
    console.log(`flying car hull: ${tri} triangles`);
    expect(tri).toBeGreaterThanOrEqual(K.minTriangles);
    expect(tri).toBeLessThanOrEqual(K.maxTriangles);
    const p = buildFlyingCars(24);
    expect(p.body).toBeInstanceOf(THREE.InstancedMesh);
    expect(p.ground).toBeInstanceOf(THREE.InstancedMesh);
    expect(Array.isArray(p.body.material)).toBe(false);
    // the hull on the bloom layer (its lights only there), the ground glow not (painted light)
    expect(p.body.layers.isEnabled(BLOOM_LAYER)).toBe(true);
    expect(p.ground.layers.isEnabled(BLOOM_LAYER)).toBe(false);
  });

  it('the hull faces out: the roof up, the belly down, the nose forward (+x), the tail back', () => {
    const g = flyingCarGeometry();
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
    let roof = 0, belly = 0, nose = 0;
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (u > 0.3 && u < 0.6 && Math.abs(v - 0.5) < 0.01) { expect(nor.getZ(i)).toBeGreaterThan(0.8); roof++; }
      if (u > 0.3 && u < 0.6 && (v < 0.01 || v > 0.99)) { expect(nor.getZ(i)).toBeLessThan(-0.8); belly++; }
      if (u > 0.01 && u < 0.03 && Math.abs(v - 0.25) < 0.01) { expect(nor.getX(i)).toBeGreaterThan(0.3); nose++; }
    }
    expect(roof && belly && nose).toBeTruthy();
    const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
    expect(box.max.x - box.min.x).toBeCloseTo(K.length, 3);
    expect(box.max.y - box.min.y).toBeLessThanOrEqual(2 * K.halfWidth * 1.01) // the spline overshoots a few mm;
    expect(box.max.z - box.min.z).toBeGreaterThan(1.0);
    expect(box.max.z - box.min.z).toBeLessThan(1.4);
  });

  it('the long section is smooth: stations monotonic from the nose to the tail, the cabin the highest part', () => {
    const us = carStations();
    expect(us[0]).toBe(0); expect(us[us.length - 1]).toBe(1);
    for (let i = 1; i < us.length; i++) expect(us[i]).toBeGreaterThan(us[i - 1]);
    const tops = us.map((u) => carSection(u).top);
    const peak = us[tops.indexOf(Math.max(...tops))];
    expect(peak).toBeGreaterThan(0.3); expect(peak).toBeLessThan(0.55);
    for (const u of us) { const s = carSection(u); expect(s.top).toBeGreaterThanOrEqual(s.bottom - 1e-9); }
  });

  it('the lights: no bloom by day (painted), over story 8\'s threshold (0.55) at night; the evening between', () => {
    const day = carLightsOn(0, 0), night = carLightsOn(1, 0), evening = carLightsOn(0, 1);
    expect(day).toBe(0); expect(night).toBe(1); expect(evening).toBe(0.5);
    const rows = [['band', K.color.cyan], ['tail', K.color.orange], ['under', K.color.cyan]] as const;
    for (const [k, hex] of rows) {
      const d = carEmissive(K.emissive[k], day), n = carEmissive(K.emissive[k], night);
      console.log(`${k}: day ${d} (lum ${luminance(hex, d).toFixed(3)}, bloom ${bloomsAt(hex, d).toFixed(2)}), night ${n} (lum ${luminance(hex, n).toFixed(3)}, bloom ${bloomsAt(hex, n).toFixed(2)})`);
      expect(bloomsAt(hex, d)).toBe(0);
      expect(bloomsAt(hex, n)).toBeGreaterThan(0.5);
    }
  });

  it('the moment drives the uniforms: the shadow goes with the Sun, the glow grows at night', () => {
    const p = buildFlyingCars(4);
    const ground = p.ground.material as THREE.ShaderMaterial, body = p.body.material as THREE.ShaderMaterial;
    p.setMoment({ sun: [0.3, -0.5, 0.8], sunColor: '#fff6e8', sunK: 0.9, horizon: '#8ea3c6', zenith: '#3d5878', ground: '#2b3038', lit: 0 });
    const dayGlow = ground.uniforms.uGlow.value, dayShadow = ground.uniforms.uShadow.value;
    expect(body.uniforms.uBand.value).toBe(K.emissive.band[0]);
    p.setMoment({ sun: [0.3, -0.5, -0.2], sunColor: '#fff6e8', sunK: 0, horizon: '#1a1f3a', zenith: '#02030a', ground: '#07090d', lit: 1 });
    expect(ground.uniforms.uGlow.value).toBeGreaterThan(dayGlow);
    expect(ground.uniforms.uShadow.value).toBe(0);
    expect(dayShadow).toBeGreaterThan(0.3);
    expect(body.uniforms.uBand.value).toBe(K.emissive.band[1]);
  });
});
