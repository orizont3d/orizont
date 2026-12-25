// Local metres, +x forward, z up, standing on z = 0. Pure geometry; tested.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUS_LENGTH, TRAM_SECTION } from '../core/transit';

const WHITE: [number, number, number] = [1, 1, 1];
const GLASS: [number, number, number] = [0.11, 0.15, 0.19];
const DARK: [number, number, number] = [0.07, 0.07, 0.08];
const PANEL: [number, number, number] = [0.09, 0.13, 0.24];

/** A geometry painted one vertex colour (non-indexed, so every merged part has the same attributes). */
function paint(g: THREE.BufferGeometry, c: [number, number, number]): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  const n = ng.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(c, i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}
const box = (lx: number, ly: number, lz: number, x: number, y: number, z0: number, c: [number, number, number]) =>
  paint(new THREE.BoxGeometry(lx, ly, lz).translate(x, y, z0 + lz / 2), c);
/** A side profile (x along, y up) extruded `width` metres across, centred, turned so y becomes z. */
function profile(pts: [number, number][], width: number, c: [number, number, number], bevel = 0.06): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.rotateX(Math.PI / 2).translate(0, width / 2 - bevel, 0);
  g.deleteAttribute('normal');
  const p = paint(g, c);
  p.computeVertexNormals();
  return p;
}
const wheel = (x: number, y: number, r: number, w: number) => paint(new THREE.CylinderGeometry(r, r, w, 10).translate(x, y, r), DARK);
const merged = (parts: THREE.BufferGeometry[]) => {
  for (const p of parts) if (!p.getAttribute('normal')) p.computeVertexNormals();
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
};

/** A car (hatchback / small sedan, 4.4 x 1.8 x 1.5 m): a bevelled body, a glass house set in, a roof, four tyres. */
export function sedanGeometry(): THREE.BufferGeometry {
  const body = profile([[-2.2, 0.28], [2.2, 0.28], [2.22, 0.62], [2.05, 0.9], [0.95, 0.98], [-2.1, 1.0], [-2.22, 0.72]], 1.8, WHITE, 0.08);
  const glass = profile([[-1.75, 0.97], [0.95, 0.97], [0.25, 1.4], [-1.45, 1.42], [-1.95, 1.0]], 1.66, GLASS, 0.04);
  const roof = profile([[-1.42, 1.4], [0.22, 1.4], [0.16, 1.47], [-1.36, 1.49]], 1.56, WHITE, 0.03);
  const tyres = [[1.35, 0.84], [1.35, -0.84], [-1.4, 0.84], [-1.4, -0.84]].map(([x, y]) => wheel(x, y, 0.32, 0.22));
  return merged([body, glass, roof, ...tyres]);
}

/** One section of the articulated tram (TRAM_SECTION long, 2.4 m wide, 3.2 m to the panels): a low skirt, the body,
 *  a tall glass band cut by pillars, the roof and a row of solar panels on it. Three sections make a tram. */
export function tramSectionGeometry(): THREE.BufferGeometry {
  const L = TRAM_SECTION, W = 2.4;
  const parts = [
    box(L - 0.8, W - 0.2, 0.3, 0, 0, 0.05, DARK),
    box(L, W, 0.85, 0, 0, 0.35, WHITE),
    box(L - 0.1, W - 0.06, 1.55, 0, 0, 1.2, GLASS),
    box(L, W, 0.3, 0, 0, 2.75, WHITE),
  ];
  for (let x = -L / 2 + 0.05; x <= L / 2; x += 1.6) parts.push(box(0.14, W + 0.02, 1.55, Math.min(L / 2 - 0.07, x), 0, 1.2, WHITE));
  for (let i = 0; i < 5; i++) for (const y of [-0.55, 0.55]) parts.push(box(1.65, 0.95, 0.07, -L / 2 + 0.95 + i * 1.9, y, 3.05, PANEL));
  return merged(parts);
}

/** An electric bus (BUS_LENGTH x 2.55 x 3.3 m): the body, the glass band with pillars, a dark windscreen, the battery
 *  pods on the roof (no exhaust), six tyres. */
export function busGeometry(): THREE.BufferGeometry {
  const L = BUS_LENGTH, W = 2.55;
  const parts = [
    box(L, W, 0.95, 0, 0, 0.3, WHITE),
    box(L - 0.4, W - 0.06, 1.35, -0.1, 0, 1.25, GLASS),
    box(0.12, W - 0.1, 1.9, L / 2 - 0.02, 0, 0.75, GLASS),
    box(L, W, 0.35, 0, 0, 2.6, WHITE),
    box(5.2, 1.7, 0.38, -1.2, 0, 2.95, [0.62, 0.65, 0.68]),
  ];
  for (let x = -L / 2 + 0.3; x < L / 2 - 0.5; x += 1.9) parts.push(box(0.16, W + 0.02, 1.35, x, 0, 1.25, WHITE));
  for (const x of [3.6, -1.7, -3.5]) for (const y of [1.05, -1.05]) parts.push(wheel(x, y, 0.5, 0.3));
  return merged(parts);
}

/** A cyclist (1.8 m long, ~1.75 m tall): two thin wheels, the frame, the rider leaning forward. The rider takes the
 *  instance colour (the jacket), the bike stays dark. */
export function cyclistGeometry(): THREE.BufferGeometry {
  const ring = (x: number) => paint(new THREE.TorusGeometry(0.34, 0.035, 4, 14).rotateX(Math.PI / 2).translate(x, 0, 0.36), DARK);
  const parts = [
    ring(0.52), ring(-0.52),
    box(1.0, 0.05, 0.05, 0, 0, 0.62, DARK),
    box(0.06, 0.05, 0.42, -0.18, 0, 0.36, DARK),
    box(0.06, 0.5, 0.04, 0.42, 0, 0.98, DARK),
    paint(new THREE.BoxGeometry(0.34, 0.36, 0.62).rotateY(0.45).translate(-0.02, 0, 1.24), WHITE),
    box(0.16, 0.3, 0.58, -0.05, 0, 0.42, [0.16, 0.17, 0.2]),
    paint(new THREE.SphereGeometry(0.12, 8, 6).translate(0.12, 0, 1.6), [0.85, 0.66, 0.52]),
  ];
  return merged(parts);
}
