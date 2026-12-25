// Lamp models for the street lamps from OSM. The NYC cobra-head follows three.js's StreetlightGenerator
// (examples/jsm/generators/city, MIT, three.js authors): a tapered mast, an arm rising then sweeping out over the
// road, a drop luminaire with a pale lens; its material was TSL (WebGPU), so here the metal and the lens are two
// plain geometries for the WebGL path. "flat" is the Cluj family: a straight mast with a short bracket and a flat
// LED head. Models stand on z = 0 (the map's local frame, z up) with the arm reaching toward -y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type LampStyle = 'cobra' | 'flat';

function strut(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** The metal and the lens of one lamp, y up as built, then turned to z up with the arm toward -y. */
export function lampGeometry(style: LampStyle): { metal: THREE.BufferGeometry; lens: THREE.BufferGeometry; lensAt: THREE.Vector3 } {
  const h = style === 'cobra' ? 9 : 8, reach = style === 'cobra' ? 2.4 : 1.1, r = 0.1;
  const base = new THREE.CylinderGeometry(0.18, 0.22, 0.6, 8).translate(0, 0.3, 0);
  const pole = new THREE.CylinderGeometry(r, r * 1.7, h, 8).translate(0, h / 2, 0);
  let arm: THREE.BufferGeometry, head: THREE.BufferGeometry, lens: THREE.BufferGeometry, end: THREE.Vector3;
  if (style === 'cobra') {
    const a = new THREE.Vector3(0, h - 0.4, 0), k = new THREE.Vector3(0, h + 0.5, reach * 0.35);
    end = new THREE.Vector3(0, h + 0.2, reach);
    arm = mergeGeometries([strut(a, k, 0.07), strut(k, end, 0.06)])!;
    head = new THREE.BoxGeometry(0.26, 0.16, 0.7).translate(end.x, end.y - 0.05, end.z + 0.2);
    lens = new THREE.BoxGeometry(0.2, 0.05, 0.5).translate(end.x, end.y - 0.14, end.z + 0.2);
  } else {
    end = new THREE.Vector3(0, h, reach);
    arm = strut(new THREE.Vector3(0, h - 0.1, 0), end, 0.05);
    head = new THREE.BoxGeometry(0.34, 0.08, 0.62).translate(end.x, end.y, end.z + 0.25);
    lens = new THREE.BoxGeometry(0.3, 0.03, 0.56).translate(end.x, end.y - 0.055, end.z + 0.25);
  }
  const metal = mergeGeometries([base, pole, arm, head])!;
  // y up -> z up: rotating +90 degrees about x sends +y to +z and +z to -y (the arm toward -y).
  for (const g of [metal, lens]) g.rotateX(Math.PI / 2);
  const lensAt = new THREE.Vector3(end.x, -(end.z + 0.2), end.y - 0.14);
  return { metal, lens, lensAt };
}
