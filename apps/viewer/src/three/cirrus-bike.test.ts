import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCirrus, cirrusTrailMesh, litAt, setCirrusTrail, shellAt } from './cirrus-bike';
import { triangles } from './bike-model';
import { BLOOM_LAYER } from './bloom-layer';
import { CIRRUS, EVENING_BLOOM_THRESHOLD, ILLUSTRATIVE_LABEL, ILLUSTRATIVE_SHORT, ILLUSTRATIVE_SHORT_OF, bikeModelOf, bloomsAt, luminance, rotorAngle, wheelAngle } from '../core/cirrus';
import { TRAIL, trailRibbon } from '../core/cirrus-pose';

/** The linear colour a light mesh is drawn with: a glow material's colour, or a shader's uColor. */
const lightColour = (mesh: THREE.Mesh): THREE.Color => {
  const mat = mesh.material as THREE.MeshBasicMaterial | THREE.ShaderMaterial;
  return (mat as THREE.ShaderMaterial).isShaderMaterial ? (mat as THREE.ShaderMaterial).uniforms.uColor.value as THREE.Color : (mat as THREE.MeshBasicMaterial).color;
};

describe('Cirrus, the concept motorcycle', () => {
  const m = buildCirrus();
  // The machine's own box, without the light painted on the road round it (stage 4: a quad to the cone's end).
  const box = new THREE.Box3();
  for (const c of m.group.children) if (c !== m.glows[3]) box.expandByObject(c);

  it('is under 8,000 triangles', () => {
    expect(triangles(m.group)).toBeLessThan(CIRRUS.maxTriangles);
    expect(triangles(m.group)).toBeGreaterThan(2000);
  });
  it('is about 2.4 m long (stage 5: the shell closes over both wheels), under 1.6 m tall, the body 0.4 m wide, on the ground, facing +y', () => {
    expect(box.max.y - box.min.y).toBeGreaterThan(2.1);
    expect(box.max.y - box.min.y).toBeLessThan(2.5);
    expect(box.min.z).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.z).toBeGreaterThan(1.2); // stage 5: the rider low over the tank
    expect(box.max.z).toBeLessThan(1.6);
    expect(box.max.x - box.min.x).toBeLessThan(0.65); // with the rider's knees
    const nose = new THREE.Box3().setFromObject(m.group.children[0]);
    expect(nose.max.x - nose.min.x).toBeGreaterThan(0.35);
    expect(nose.max.x - nose.min.x).toBeLessThan(0.45);
    expect(nose.max.y).toBeGreaterThan(Math.abs(nose.min.y) - 0.1);
  });
  it('has two wheels one wheelbase apart, the rear one behind', () => {
    expect(m.wheels).toHaveLength(2);
    expect(m.wheels[1].position.y - m.wheels[0].position.y).toBeCloseTo(CIRRUS.wheelbase, 6);
    expect(m.wheels[0].position.z).toBeCloseTo(CIRRUS.R, 6);
  });
  it('has one lit ring per wheel, its 12 ticks in the shader, turning with the wheel; a painted glow beside it', () => {
    for (const w of m.wheels) {
      const rings = w.children.filter((c) => c.layers.isEnabled(BLOOM_LAYER)) as THREE.Mesh[];
      expect(rings).toHaveLength(1);
      const mat = rings[0].material as THREE.ShaderMaterial;
      expect(mat.uniforms.uTicks.value).toBe(CIRRUS.ticks);
      expect(mat.uniforms.uDim.value).toBe(CIRRUS.emissive.ringDim);
      expect(mat.fragmentShader).toContain('cos(');
      // The glow annulus is in the wheel group too (it turns), additive, off the bloom layer, from inside the band out to the tyre.
      const glowDisc = w.children.find((c) => m.glows.includes(c)) as THREE.Mesh;
      expect(glowDisc).toBeDefined();
      expect(glowDisc.layers.isEnabled(BLOOM_LAYER)).toBe(false);
      expect((glowDisc.material as THREE.ShaderMaterial).blending).toBe(THREE.AdditiveBlending);
      expect((glowDisc.material as THREE.ShaderMaterial).depthWrite).toBe(false);
    }
    // Stage 5: the circle sits on the closed wheel's face just inside the metal rim lip, the tyre's inner edge.
    expect(CIRRUS.ringR + CIRRUS.ringT).toBeLessThanOrEqual(CIRRUS.R - CIRRUS.tyreR - CIRRUS.rimLip + 0.001);
    expect(CIRRUS.ringR).toBeGreaterThan(0.7 * (CIRRUS.R - CIRRUS.tyreR)); // a large circle, not a hub ring
  });
  it('puts only the lights on the bloom layer, none brighter than 2 (linear); the painted glows never bloom', () => {
    expect(m.lights.length).toBeGreaterThan(5);
    expect(m.glows.length).toBe(4); // two wheels, the tail's halo, the light on the road (stage 4)
    const lit = new Set<THREE.Object3D>(m.lights);
    m.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      expect(mesh.layers.isEnabled(BLOOM_LAYER), mesh.type).toBe(lit.has(mesh));
      if (lit.has(mesh)) {
        const c = lightColour(mesh);
        expect(Math.max(c.r, c.g, c.b)).toBeLessThanOrEqual(2);
        expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(0.3);
      }
    });
    for (const g of m.glows) expect((g as THREE.Mesh).layers.isEnabled(BLOOM_LAYER)).toBe(false);
  });
  it('paints every lit surface with the rim light and the reflected sky (stage 5); the tyres get the block tread', () => {
    const keys = new Set<string>();
    m.group.traverse((o) => {
      const mats = ([] as THREE.Material[]).concat(((o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined) ?? []);
      for (const mat of mats) if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const key = mat.customProgramCacheKey();
        expect(key.startsWith('cirrus-paint-')).toBe(true);
        keys.add(key);
      }
    });
    for (const k of ['shell', 'cover', 'helmet', 'suit', 'tyre', 'metal', 'glass']) expect(keys.has(`cirrus-paint-${k}`)).toBe(true);
    expect(CIRRUS.rim.strength).toBeLessThan(0.6); // discreet: an edge, not a glow suit
    expect(() => m.setCamera(10, -25, 8)).not.toThrow();
  });
  it('uses the palette: the dark graphite body, cyan and orange lights, amber eyes', () => {
    const body = m.group.children[0] as THREE.Mesh;
    expect((body.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('1b2430');
    expect(CIRRUS.color.cyan).toBe('#22D3EE'); expect(CIRRUS.color.orange).toBe('#FF8A3D');
  });
});

describe('Cirrus moves as a function of the metres ridden', () => {
  it('turns a wheel by d / R and the rotor slower', () => {
    expect(wheelAngle(CIRRUS.R * 2 * Math.PI)).toBeCloseTo(2 * Math.PI, 9);
    expect(rotorAngle(10)).toBeCloseTo(wheelAngle(10) / CIRRUS.rotorSlowdown, 12);
  });
  it('gives the same pose for the same distance after a jump forward and back', () => {
    const m = buildCirrus();
    const read = () => [...m.wheels.map((w) => w.rotation.x), m.cranks.rotation.x];
    m.setDistance(37.25 * 9);
    const a = read();
    m.setDistance(80 * 9); m.setDistance(3);
    m.setDistance(37.25 * 9);
    expect(read()).toEqual(a);
    expect(a[0]).toBeCloseTo(-wheelAngle(37.25 * 9), 12);
  });
});

describe('the emissive multipliers against story 8\'s bloom threshold (0.55 in stories/08-utopia-cluj.json)', () => {
  const T = EVENING_BLOOM_THRESHOLD;
  it('reads the story\'s threshold', () => {
    expect(T).toBe(0.55);
    expect(luminance('#ffffff', 1)).toBeCloseTo(1, 6);
    expect(luminance(CIRRUS.color.cyan, 1)).toBeCloseTo(0.531, 2);
    expect(luminance(CIRRUS.color.orange, 1)).toBeCloseTo(0.398, 2);
  });
  it('blooms the ring\'s segments, the tail bar and the amber eyes clearly at night (over half kept)', () => {
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.ring, T)).toBeGreaterThan(0.5);
    expect(bloomsAt(CIRRUS.color.orange, CIRRUS.emissive.tail, T)).toBeGreaterThan(0.5);
    expect(bloomsAt(CIRRUS.color.eye, CIRRUS.emissive.eye, T)).toBeGreaterThan(0.5);
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.spine, T)).toBeGreaterThan(0.2); // a thin line: a little
  });
  it('keeps the dim ring, the dorsal line and the painted glows under the threshold (no halo on them)', () => {
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.ring * CIRRUS.emissive.ringDim, T)).toBe(0);
    expect(bloomsAt(CIRRUS.color.orange, CIRRUS.emissive.dorsal, T)).toBe(0);
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.glow, T)).toBe(0);
    expect(bloomsAt(CIRRUS.color.orange, CIRRUS.emissive.trail * CIRRUS.trail.opacity, T)).toBe(0);
  });
  it('never saturates: no multiplier over 2, and nothing is white', () => {
    for (const k of Object.values(CIRRUS.emissive)) expect(k).toBeLessThanOrEqual(2);
    expect(luminance(CIRRUS.color.cyan, CIRRUS.emissive.ring)).toBeLessThan(0.9);
    expect(luminance(CIRRUS.color.orange, CIRRUS.emissive.tail)).toBeLessThan(0.9);
  });
});

describe('the trail as light', () => {
  const pts = Array.from({ length: 24 }, (_, k) => ({ x: 0.1 * k, y: -0.5 * (23 - k) }));
  it('fades along and narrows to the tail: 0 at the oldest point, 1 at the newest, the half width x taper at the tail', () => {
    const r = trailRibbon(pts, TRAIL.width, CIRRUS.trail.taper);
    expect(r.positions.length).toBe(23 * 6 * 3);
    expect(r.along[0]).toBe(0); expect(r.along[1]).toBe(0);
    expect(r.along[r.along.length - 1]).toBe(1);
    expect(new Set(Array.from(r.side))).toEqual(new Set([-1, 1]));
    // Stage 4: both vertices of a pair sit ON the centre line (the shader pushes them apart towards the eye); the
    // half width is the width x taper / 2 at the oldest point and the width / 2 at the newest; the direction is unit.
    const n = r.along.length;
    for (const [i, j] of [[0, 1], [n - 3, n - 1]]) for (let c = 0; c < 3; c++) expect(r.positions[3 * i + c]).toBe(r.positions[3 * j + c]);
    expect(r.width[0]).toBeCloseTo((TRAIL.width * CIRRUS.trail.taper) / 2, 6);
    expect(r.width[n - 1]).toBeCloseTo(TRAIL.width / 2, 6);
    for (let i = 0; i < n; i++) { expect(r.positions[3 * i + 2]).toBe(0); expect(Math.hypot(r.dir[3 * i], r.dir[3 * i + 1], r.dir[3 * i + 2])).toBeCloseTo(1, 6); }
    expect(r.dir[1]).toBeGreaterThan(0.9); // the points run north: so does the direction
    // A point with a height keeps it (the tail bar's, stage 4).
    const up = trailRibbon([{ x: 0, y: 0, z: 0.84 }, { x: 0, y: 1, z: 0.8 }], 0.12);
    expect(up.positions[2]).toBeCloseTo(0.84, 6); expect(up.positions[up.positions.length - 1]).toBeCloseTo(0.8, 6);
  });
  it('stands as a wall of light from the road to over the tail bar, sharing the model\'s day level, 7.6 m long (stage 5)', () => {
    const m = buildCirrus();
    const mesh = cirrusTrailMesh(m.camera, m.lit);
    const mat = mesh.material as THREE.ShaderMaterial;
    expect(mat.uniforms.uLit).toBe(m.lit);
    expect(mat.vertexShader).toContain('position.z - uH');
    expect(mat.vertexShader).toContain('position.z + uTop');
    expect(mat.uniforms.uH.value).toBe(CIRRUS.trail.height);
    expect(mat.uniforms.uFade.value).toBe(CIRRUS.trail.fade);
    expect(CIRRUS.trail.fade).toBeGreaterThanOrEqual(2);
    expect(CIRRUS.trail.height + CIRRUS.trail.top).toBeLessThan(1.1); // tall, but under the rider's head
    expect(TRAIL.behind + (TRAIL.n - 1) * TRAIL.step).toBeLessThan(8); // shorter than stage 3's 12.6 m
    expect(TRAIL.width).toBeLessThan(0.14);
    expect(CIRRUS.trail.height).toBeCloseTo(0.84, 6); // the tail bar's height
  });
  it('is empty for fewer than two points (reduced motion, the start of the line) and hides its mesh', () => {
    expect(trailRibbon([], 0.14).positions.length).toBe(0);
    expect(trailRibbon([{ x: 0, y: 0 }], 0.14).positions.length).toBe(0);
    const mesh = cirrusTrailMesh();
    expect(mesh.layers.isEnabled(BLOOM_LAYER)).toBe(false);
    const mat = mesh.material as THREE.ShaderMaterial;
    expect(mat.blending).toBe(THREE.AdditiveBlending);
    expect(mat.depthWrite).toBe(false);
    setCirrusTrail(mesh, pts);
    expect(mesh.visible).toBe(true);
    setCirrusTrail(mesh, []);
    expect(mesh.visible).toBe(false);
  });
});

describe('the flag and the label', () => {
  it('knows two models and defaults to the classic one', () => {
    expect(bikeModelOf('cirrus')).toBe('cirrus');
    expect(bikeModelOf(undefined)).toBe('classic');
    expect(bikeModelOf('x')).toBe('classic');
  });
  it('says the vehicle is illustrative and the route is real', () => {
    expect(ILLUSTRATIVE_LABEL).toMatch(/^Illustrative vehicle/);
    expect(ILLUSTRATIVE_LABEL).toMatch(/GPX/);
    expect(ILLUSTRATIVE_SHORT).toBe('Illustrative vehicle');
    expect(ILLUSTRATIVE_LABEL + ILLUSTRATIVE_SHORT).not.toMatch(/[\u2013\u2014]/);
  });
  it('has the corner line in both languages, short, without dashes (stage 4)', () => {
    expect(ILLUSTRATIVE_SHORT_OF.en).toBe(ILLUSTRATIVE_SHORT);
    expect(ILLUSTRATIVE_SHORT_OF.ro).toBe('Vehicul ilustrativ');
    for (const t of Object.values(ILLUSTRATIVE_SHORT_OF)) { expect(t.length).toBeLessThan(24); expect(t).not.toMatch(/[\u2013\u2014]/); }
  });
});

describe('stage 4: the pulse on the spine, the light on the road, the bank kept off it', () => {
  const m = buildCirrus();
  const spine = m.lights.find((o) => ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.uPulse) as THREE.Mesh;
  const spineMat = spine.material as THREE.ShaderMaterial;
  const ground = m.glows[3] as THREE.Mesh;
  const groundMat = ground.material as THREE.ShaderMaterial;
  it('breathes between under the threshold and just over it, on the clock it is given; still at pulse 0', () => {
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.pulse.low, EVENING_BLOOM_THRESHOLD)).toBe(0);
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.spine, EVENING_BLOOM_THRESHOLD)).toBeLessThanOrEqual(0.5);
    expect(spineMat.uniforms.uLow.value).toBeCloseTo(CIRRUS.pulse.low / CIRRUS.emissive.spine, 9);
    expect(spineMat.uniforms.uPulse.value).toBe(0); // until the layer says otherwise
    m.setTime(2.5, 1);
    expect(spineMat.uniforms.uTime.value).toBe(2.5); expect(spineMat.uniforms.uPulse.value).toBe(1);
    m.setTime(2.5, 0);
    expect(spineMat.uniforms.uPulse.value).toBe(0);
    expect(spineMat.fragmentShader).toContain('uTime / uPeriod');
    expect(CIRRUS.pulse.period).toBeGreaterThanOrEqual(2); // slow
  });
  it('paints the rings\' pools, the headlight\'s cone and (stage 5) the contact shadow on one ground quad, off the bloom layer', () => {
    expect(ground.geometry.type).toBe('PlaneGeometry');
    expect(groundMat.blending).toBe(THREE.CustomBlending); // light as rgb (One), the shadow as alpha (OneMinusSrcAlpha)
    expect(groundMat.blendSrc).toBe(THREE.OneFactor); expect(groundMat.blendDst).toBe(THREE.OneMinusSrcAlphaFactor);
    expect(groundMat.fragmentShader).toContain('sdRoundBox');
    expect(groundMat.depthWrite).toBe(false);
    expect(ground.layers.isEnabled(BLOOM_LAYER)).toBe(false);
    expect(bloomsAt(CIRRUS.color.cyan, CIRRUS.emissive.pool, EVENING_BLOOM_THRESHOLD)).toBe(0);
    expect(bloomsAt(CIRRUS.color.beam, CIRRUS.emissive.beam, EVENING_BLOOM_THRESHOLD)).toBe(0);
    const box = new THREE.Box3().setFromObject(ground);
    expect(box.max.y).toBeGreaterThan(1 + CIRRUS.beam.length - 0.1); // reaches the end of the cone
    expect(box.min.y).toBeLessThan(-CIRRUS.wheelbase / 2 - 0.5); // and round the rear wheel
    expect(ground.position.z).toBeGreaterThan(0); expect(ground.position.z).toBeLessThan(0.06);
  });
  it('comes on with the night (the cone) and stays flat while the machine banks', () => {
    expect(groundMat.uniforms.uNight.value).toBe(0);
    m.setNight(0.8);
    expect(groundMat.uniforms.uNight.value).toBe(0.8);
    m.setLean(0.3);
    expect(ground.rotation.y).toBeCloseTo(-0.3, 9);
    m.setLean(0);
    expect(ground.rotation.y).toBeCloseTo(0, 12);
  });
  it('stays under the triangle budget, no three light', () => {
    expect(triangles(m.group)).toBeLessThan(CIRRUS.maxTriangles);
    let lights = 0;
    m.group.traverse((o) => { if ((o as THREE.Light).isLight) lights++; });
    expect(lights).toBe(0);
  });
});

describe('stage 5: realism by day, the light-cycle look by night', () => {
  const m = buildCirrus();
  const meshes: THREE.Mesh[] = [];
  m.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  it('has fewer meshes than stage 4 (32): merged lines, suit, halos and wheel lights; triangles under 8,000', () => {
    expect(meshes.length).toBeLessThanOrEqual(23);
    const n = triangles(m.group);
    expect(n).toBeLessThan(CIRRUS.maxTriangles);
    expect(n).toBeGreaterThan(5000);
  });
  it('lofts one closed shell whose normals face out, over both wheels', () => {
    const g = (m.group.children[0] as THREE.Mesh).geometry;
    expect(g.getAttribute('aGloss')).toBeDefined();
    const p = g.attributes.position as THREE.BufferAttribute, nrm = g.attributes.normal as THREE.BufferAttribute;
    let out = 0, all = 0;
    for (let i = 0; i < p.count; i++) {
      const s = shellAt(p.getY(i)), mid = (s.top + s.bot) / 2;
      const d = new THREE.Vector3(p.getX(i), 0, p.getZ(i) - mid);
      if (d.length() < 0.03) continue;
      all++; if (d.dot(new THREE.Vector3(nrm.getX(i), 0, nrm.getZ(i))) > 0) out++;
    }
    expect(out / all).toBeGreaterThan(0.95);
    for (const y of [-CIRRUS.wheelbase / 2, CIRRUS.wheelbase / 2]) {
      const s = shellAt(y);
      expect(s.bot).toBeLessThan(2 * CIRRUS.R); // the shell closes over the wheel's top
      expect(s.hw).toBeGreaterThan(CIRRUS.tyreWR + 0.03); // and is wider than the tyre
    }
  });
  it('keeps every light under the bloom threshold by day and full at night', () => {
    expect(litAt(1)).toBe(1);
    expect(litAt(0)).toBe(CIRRUS.lit.day);
    for (const [hex, k] of [[CIRRUS.color.cyan, CIRRUS.emissive.ring], [CIRRUS.color.orange, CIRRUS.emissive.tail], [CIRRUS.color.eye, CIRRUS.emissive.eye], [CIRRUS.color.cyan, CIRRUS.emissive.spine]] as const) {
      expect(bloomsAt(hex, k * litAt(0))).toBe(0);
      expect(luminance(hex, k * litAt(0))).toBeGreaterThan(0.25); // visible by day, not off
    }
    m.setNight(0);
    const ring = m.lights[0] as THREE.Mesh;
    const day = lightColour(ring).g;
    m.setNight(1);
    expect(lightColour(ring).g / day).toBeCloseTo(1 / CIRRUS.lit.day, 5);
    expect(m.lit.value).toBe(1);
    m.setNight(0);
    expect(m.lit.value).toBe(CIRRUS.lit.day);
  });
  it('puts the large segmented circle on both wheel faces and a solid line on each tyre edge, in one light mesh per wheel', () => {
    for (const w of m.wheels) {
      const ring = w.children.find((c) => c.layers.isEnabled(BLOOM_LAYER)) as THREE.Mesh;
      const solid = ring.geometry.getAttribute('aSolid') as THREE.BufferAttribute;
      const vals = new Set(Array.from(solid.array as Float32Array));
      expect(vals).toEqual(new Set([0, 1]));
      const b = new THREE.Box3().setFromBufferAttribute(ring.geometry.attributes.position as THREE.BufferAttribute);
      expect(b.min.x).toBeLessThan(0); expect(b.max.x).toBeGreaterThan(0); // both faces
      const mats = (w.children[0] as THREE.Mesh).material as THREE.Material[];
      expect(mats).toHaveLength(3); // rubber, metal, cover
    }
  });
  it('is deterministic: two builds give the same geometry', () => {
    const a = buildCirrus(), b = buildCirrus();
    const pa = ((a.group.children[0] as THREE.Mesh).geometry.attributes.position.array as Float32Array);
    const pb = ((b.group.children[0] as THREE.Mesh).geometry.attributes.position.array as Float32Array);
    expect(Array.from(pa)).toEqual(Array.from(pb));
  });
});
