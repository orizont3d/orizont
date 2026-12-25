import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CLOUDS, SKIES, withSky, type Clouds } from './clouds';
import { discCloudsAt, reachOf } from './disc-clouds';
import { discGateAt, discHomographyInverse, litWeight, SEASON_RAYS, sunUvAny } from './god-rays';

const sky = (s: Clouds['sky'], over: Partial<Clouds> = {}) => ({ ...withSky({ ...CLOUDS, mode: 'sprite', sky: s, wind: 135, drift: 1.4 }), ...over });

describe('clouds over the disc (core/disc-clouds.ts)', () => {
  it('keeps every cloud whole inside the disc, at every moment of a long clip', () => {
    for (const s of ['clear', 'scattered', 'broken', 'overcast'] as const) {
      for (let t = 0; t < 600; t += 0.7) {
        for (const c of discCloudsAt(10, -20, 300, t, sky(s), 350)) {
          expect(Math.hypot(c.x - 10, c.y + 20) + reachOf(c.size, sky(s).puff)).toBeLessThanOrEqual(300 + 1e-6);
          expect(c.alt).toBeGreaterThan(350);
        }
      }
    }
  });
  it('is a pure function of time (an export frame equals the Play frame)', () => {
    expect(discCloudsAt(0, 0, 300, 12.34, sky('broken'))).toEqual(discCloudsAt(0, 0, 300, 12.34, sky('broken')));
  });
  it('moves along the wind', () => {
    const a = discCloudsAt(0, 0, 300, 10, sky('scattered')), b = discCloudsAt(0, 0, 300, 10.5, sky('scattered'));
    const w = (135 * Math.PI) / 180;
    const moved = a.map((c, i) => (b[i].x - c.x) * Math.sin(w) + (b[i].y - c.y) * Math.cos(w)).filter((d) => Math.abs(d) < 10);
    expect(moved.length).toBeGreaterThan(0);
    for (const d of moved) expect(d).toBeCloseTo(3, 5);
  });
  it('follows the sky: more clouds as it closes, none on the globe (opacity 0) or with no coverage', () => {
    const count = (s: Clouds['sky']) => Math.max(...[0, 5, 10, 20, 40].map((t) => discCloudsAt(0, 0, 300, t, sky(s)).length));
    expect(count('clear')).toBeLessThan(count('scattered'));
    expect(count('scattered')).toBeLessThan(count('overcast'));
    expect(discCloudsAt(0, 0, 300, 3, sky('overcast', { opacity: 0 }))).toEqual([]);
    expect(discCloudsAt(0, 0, 300, 3, sky('overcast', { coverage: 0 }))).toEqual([]);
    expect(SKIES.overcast.size).toBeGreaterThan(SKIES.clear.size);
  });
});

/** A pitched camera over a mercator point, as MapLibre's main matrix would map it (column-major). */
function matrixOver(centre: [number, number], r: number, pitchDeg: number) {
  const cam = new THREE.PerspectiveCamera(36.87, 16 / 9, r * 0.01, r * 100);
  const p = (pitchDeg * Math.PI) / 180, d = r * 1.6;
  cam.up.set(0, 0, 1);
  cam.position.set(centre[0], centre[1] - d * Math.sin(p), d * Math.cos(p));
  cam.lookAt(centre[0], centre[1], 0);
  cam.updateMatrixWorld(true);
  return new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
}
const project = (m: number[], x: number, y: number, z = 0) => {
  const v = new THREE.Vector4(x, y, z, 1).applyMatrix4(new THREE.Matrix4().fromArray(m));
  return { u: (v.x / v.w) * 0.5 + 0.5, v: (v.y / v.w) * 0.5 + 0.5 };
};

describe('the rays only over the disc (core/god-rays.ts discGateAt)', () => {
  const c: [number, number] = [0.5655, 0.3610], r = 300 * 3.7e-8;
  const m = matrixOver(c, r, 66);
  const h = discHomographyInverse(m, c, r)!;
  it('is 1 over the ground inside the disc and 0 outside it', () => {
    for (const a of [0, 1, 2, 3, 4, 5]) {
      const ang = (a * Math.PI) / 3;
      const inside = project(m, c[0] + Math.cos(ang) * r * 0.5, c[1] + Math.sin(ang) * r * 0.5);
      const outside = project(m, c[0] + Math.cos(ang) * r * 1.2, c[1] + Math.sin(ang) * r * 1.2);
      expect(discGateAt(h, inside.u, inside.v)).toBeCloseTo(1, 6);
      expect(discGateAt(h, outside.u, outside.v)).toBe(0);
    }
  });
  it('is 0 in the sky (above the horizon)', () => {
    const flat = matrixOver(c, r, 85);
    expect(discGateAt(discHomographyInverse(flat, c, r)!, 0.5, 0.999)).toBe(0);
  });
  it('lit source: the Sun anywhere up counts, none under the horizon', () => {
    expect(litWeight(-1)).toBe(0);
    expect(litWeight(55)).toBe(1);
    expect(sunUvAny(m, [c[0], c[1] + 1, 1])).not.toBeNull();
  });
});

describe('the seasons\' rays', () => {
  it('evident in spring and summer, warmer in summer, none in autumn and on the globe, weak in winter', () => {
    expect(SEASON_RAYS.spring.intensity).toBeGreaterThanOrEqual(0.4);
    expect(SEASON_RAYS.summer.intensity).toBeGreaterThan(SEASON_RAYS.spring.intensity);
    const warm = (hex: string) => { const k = new THREE.Color(hex); return k.r - k.b; };
    expect(warm(SEASON_RAYS.summer.color)).toBeGreaterThan(warm(SEASON_RAYS.spring.color));
    expect(SEASON_RAYS.autumn.intensity).toBe(0);
    expect(SEASON_RAYS.globe.intensity).toBe(0);
    expect(SEASON_RAYS.winter.intensity).toBeLessThanOrEqual(0.15);
  });
});
