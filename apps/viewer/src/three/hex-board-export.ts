// The hex board as a 3D model: the prisms as they stand at the END of the step, merged into one mesh with a color
// per vertex (top face = the cell's data color, sides = the neutral tone), in metres around the board's centre. glTF
// is y-up: x east, y up, z south. Pure geometry; the GLB is written by three/model-export.ts toGlb. The symbols are
// left out: they are drawn, not data.
import * as THREE from 'three';
import { NO_DATA_COLOR, type PrismInstance } from '../core/hex-board';

export function hexBoardScene(draw: { prisms: PrismInstance[]; sideColor: string; gap: number }): THREE.Scene {
  const scene = new THREE.Scene();
  const pos: number[] = [], col: number[] = [];
  const side = new THREE.Color(draw.sideColor), top = new THREE.Color();
  const seen = new Set<string>();
  let n = 0;
  for (const p of draw.prisms) {
    const s = p.to;
    if (s.hidden) continue;
    // Seven parts of one parent are the same prism at a coarser size: written once.
    const key = `${s.x.toFixed(2)}|${s.y.toFixed(2)}|${s.radius.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key); n += 1;
    // No stripes in a model: a cell without residents is the no-data gray.
    top.set(s.hatch ? NO_DATA_COLOR : s.color);
    const r = s.radius * (1 - draw.gap), h = Math.max(s.height, 1);
    const v = (i: number, z: number): [number, number, number] => { const a = s.rot + (i * Math.PI) / 3; return [s.x + r * Math.cos(a), z, -(s.y + r * Math.sin(a))]; };
    const put = (q: [number, number, number], c: THREE.Color) => { pos.push(q[0], q[1], q[2]); col.push(c.r, c.g, c.b); };
    for (let i = 0; i < 6; i++) {
      put([s.x, h, -s.y], top); put(v(i, h), top); put(v(i + 1, h), top);
      put(v(i, 0), side); put(v(i + 1, 0), side); put(v(i + 1, h), side);
      put(v(i, 0), side); put(v(i + 1, h), side); put(v(i, h), side);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.name = 'Hex board';
  scene.add(mesh);
  scene.userData = { units: 'metres', up: 'y', origin: 'centre of the cells', prisms: n, top_face: 'share of residents within 10 minutes\' walk of a park, by class (estimated)', hatched_in_app: 'cells without residents are the gray ones' };
  return scene;
}
