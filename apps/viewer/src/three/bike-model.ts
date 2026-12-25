// The bicycle: built from primitives, no model file (no licence, nothing to download). Two wheels
// (a rim and two crossed spokes, turning with the speed), a diamond frame of thin tubes, the fork, the handlebar, the
// saddle, the cranks with their pedals (turning slower than the wheels) and a schematic rider in the theme's accent.
// Faces +y (north) before its heading turns it; the ground is z = 0. Under 1,500 triangles.
import * as THREE from 'three';

type P = [number, number, number];

/** A thin cylinder from a to b (five sides, open: nobody looks into a 3 cm tube). */
function tube(a: P, b: P, r: number, mat: THREE.Material): THREE.Mesh {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5, 1, true), mat);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  return m;
}

const R = 0.34; // wheel radius, m (a 700c wheel with its tyre)

function wheel(mat: THREE.Material, y: number): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.022, 4, 18), mat);
  rim.rotation.y = Math.PI / 2; // the rim in the y-z plane, its axle along x
  g.add(rim);
  for (const a of [0, Math.PI / 2]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.008, 2 * R, 0.008), mat);
    s.rotation.x = a;
    g.add(s);
  }
  g.position.set(0, y, R + 0.022); // the tyre touches the ground
  return g;
}

export interface BikeModel { group: THREE.Group; wheels: THREE.Group[]; cranks: THREE.Group; rider: THREE.Group;
  /** A model whose parts are a pure function of the metres ridden (Cirrus): the layer calls it instead of turning the wheels by speed x dt. */
  setDistance?: (d: number) => void }

export function buildBike(frameColor: string, riderColor: string): BikeModel {
  const group = new THREE.Group();
  const frame = new THREE.MeshLambertMaterial({ color: new THREE.Color(frameColor) });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color('#1c2024') });
  const rider = new THREE.MeshLambertMaterial({ color: new THREE.Color(riderColor) });
  const wheels = [wheel(dark, -0.52), wheel(dark, 0.52)];
  for (const w of wheels) group.add(w);
  const rear: P = [0, -0.52, R], front: P = [0, 0.52, R], bb: P = [0, -0.02, 0.3], seat: P = [0, -0.2, 0.86], head: P = [0, 0.42, 0.88], headLow: P = [0, 0.46, 0.72];
  for (const [a, b] of [[seat, bb], [bb, headLow], [seat, head], [bb, rear], [seat, rear], [head, front]] as [P, P][]) group.add(tube(a, b, 0.018, frame));
  // Stem and handlebar, saddle.
  const bar: P = [0, 0.38, 0.98];
  group.add(tube(head, bar, 0.015, dark), tube([-0.24, 0.38, 0.98], [0.24, 0.38, 0.98], 0.014, dark));
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.05), dark);
  saddle.position.set(0, -0.22, 0.9);
  group.add(saddle);
  // The cranks turn around the bottom bracket's axle (x).
  const cranks = new THREE.Group();
  cranks.position.set(0, bb[1], bb[2]);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.17), dark);
    arm.position.set(s * 0.08, 0, s * 0.085);
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.02), dark);
    pedal.position.set(s * 0.12, 0, s * 0.17);
    cranks.add(arm, pedal);
  }
  group.add(cranks);
  // The rider: a low-poly figure leaning on the bar (legs held still: a schematic, not an animation of pedalling).
  const r = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.42, 2, 6), rider);
  torso.position.set(0, -0.08, 1.22); torso.rotation.x = -0.75;
  const headBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 5), rider);
  headBall.position.set(0, 0.2, 1.55);
  r.add(torso, headBall);
  for (const s of [-1, 1]) {
    r.add(tube([s * 0.17, 0.08, 1.38], [s * 0.22, 0.38, 0.99], 0.04, rider)); // arm
    r.add(tube([s * 0.1, -0.2, 0.95], [s * 0.1, 0.0, 0.62], 0.055, rider));  // thigh
    r.add(tube([s * 0.1, 0.0, 0.62], [s * 0.12, -0.02, 0.32], 0.045, rider)); // shin
  }
  group.add(r);
  return { group, wheels, cranks, rider: r };
}

/** A motorcycle from the same primitives, the same parts (the
 *  wheels turn, the "cranks" are the engine's sprocket): fat wheels, a tank, an engine block, a long seat, a headlight,
 *  a fairing, and a rider crouched over the tank in a helmet. Faces +y, ground z = 0. Under 1,500 triangles. */
export function buildMoto(bodyColor: string, riderColor: string): BikeModel {
  const group = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: new THREE.Color(bodyColor) });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color('#15181c') });
  const metal = new THREE.MeshLambertMaterial({ color: new THREE.Color('#8a9099') });
  const rider = new THREE.MeshLambertMaterial({ color: new THREE.Color(riderColor) });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d6') });
  const MR = 0.32;
  const wheels = [-0.72, 0.72].map((y) => {
    const g = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(MR - 0.05, 0.065, 6, 20), dark); tyre.rotation.y = Math.PI / 2; g.add(tyre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10), metal); hub.rotation.z = Math.PI / 2; g.add(hub);
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2 * (MR - 0.08), 0.03), metal); sp.rotation.x = a; g.add(sp); }
    g.position.set(0, y, MR); group.add(g); return g;
  });
  const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.rotation.x = rx; group.add(b); return b; };
  box(0.3, 0.55, 0.34, 0, 0.0, 0.52, metal);            // the engine block
  box(0.32, 0.5, 0.22, 0, 0.22, 0.86, body, -0.12);     // the tank
  box(0.28, 0.62, 0.09, 0, -0.32, 0.86, dark, 0.05);    // the long seat
  box(0.26, 0.5, 0.16, 0, -0.66, 0.74, body, 0.35);     // the tail
  box(0.36, 0.22, 0.34, 0, 0.62, 0.98, body, -0.5);     // the fairing
  group.add(tube([0, 0.72, MR], [0, 0.55, 1.0], 0.035, metal));            // the fork
  group.add(tube([0, -0.72, MR], [0, -0.1, 0.5], 0.035, metal));           // the swing arm
  group.add(tube([-0.3, 0.5, 1.08], [0.3, 0.5, 1.08], 0.02, dark));        // the bars
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), light); lamp.position.set(0, 0.76, 0.9); group.add(lamp);
  const cranks = new THREE.Group(); cranks.position.set(0, -0.1, 0.5);
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 10), metal); sprocket.rotation.z = Math.PI / 2; cranks.add(sprocket);
  group.add(cranks);
  // The rider crouched over the tank, a helmet larger than a head.
  const r = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 2, 6), rider); torso.position.set(0, -0.05, 1.2); torso.rotation.x = -1.0; r.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 7), dark); helmet.position.set(0, 0.3, 1.42); r.add(helmet);
  for (const s2 of [-1, 1]) {
    r.add(tube([s2 * 0.18, 0.12, 1.32], [s2 * 0.28, 0.5, 1.08], 0.05, rider));    // arm
    r.add(tube([s2 * 0.16, -0.32, 0.95], [s2 * 0.2, 0.05, 0.72], 0.07, rider));   // thigh
    r.add(tube([s2 * 0.2, 0.05, 0.72], [s2 * 0.2, -0.18, 0.38], 0.06, rider));    // shin
  }
  group.add(r);
  return { group, wheels, cranks, rider: r };
}

/** Triangles drawn by a group (the budget test). */
export function triangles(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((x) => {
    const g = (x as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!g) return;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return n;
}
