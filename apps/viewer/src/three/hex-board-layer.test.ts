import { describe, expect, it } from 'vitest';
import { apronCells, boardGrid, boardInstances, h3Child, hexBoardLook, NO_DATA_COLOR, type BoardAtom } from '../core/hex-board';
import { CLASS_COLORS } from '../core/park-access';
import * as THREE from 'three';
import { hexBoardScene } from './hex-board-export';
import { cloudTemplate, houseTemplate, PIECE_FRAG, PIECE_VERT, PRISM_FRAG, PRISM_VERT, prismTemplate, treeTemplate } from './hex-board-layer';

describe('the prism template', () => {
  const t = prismTemplate();
  it('is a top fan and six side quads, no floor: 18 triangles', () => {
    expect(t.position.length / 3).toBe(54);
    expect(Array.from(t.face).filter((f) => f === 1).length).toBe(18);
    let min = Infinity, max = -Infinity;
    for (let i = 2; i < t.position.length; i += 3) { min = Math.min(min, t.position[i]); max = Math.max(max, t.position[i]); }
    expect([min, max]).toEqual([0, 1]);
  });
  it('the top faces up and every side faces out, with a face normal (flat shading)', () => {
    for (let i = 0; i < 54; i++) {
      const [x, y] = [t.position[i * 3], t.position[i * 3 + 1]], n = [t.normal[i * 3], t.normal[i * 3 + 1], t.normal[i * 3 + 2]];
      expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1, 6);
      if (t.face[i] === 1) expect(n).toEqual([0, 0, 1]);
      else { expect(n[2]).toBe(0); expect(x * n[0] + y * n[1]).toBeGreaterThan(0.8); }
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1 + 1e-6);
    }
    for (let v = 0; v < 54; v += 3) { expect(t.normal[v * 3]).toBe(t.normal[(v + 1) * 3]); expect(t.normal[v * 3]).toBe(t.normal[(v + 2) * 3]); }
  });
  it('the top\'s radial coordinate is 0 at the centre and 1 on the outline', () => {
    for (let i = 0; i < 54; i++) if (t.face[i] === 1) expect(t.rad[i]).toBeCloseTo(Math.hypot(t.position[i * 3], t.position[i * 3 + 1]), 6);
  });
});

describe('the symbols\' templates', () => {
  const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
  it('a tree is three three-sided cones, standing on the ground, one unit tall, inside its footprint', () => {
    const g = treeTemplate(), b = box(g);
    // A three-sided cone: 3 side triangles and 3 of its base, on 3 cones.
    expect(g.getAttribute('position').count).toBe(3 * 6 * 3);
    expect(b.min.z).toBeCloseTo(0, 6); expect(b.max.z).toBeCloseTo(1, 6);
    expect(Math.max(Math.abs(b.min.x), b.max.x, Math.abs(b.min.y), b.max.y)).toBeLessThanOrEqual(1 + 1e-6);
    expect(g.index).toBeNull();
  });
  it('a house stands on the ground, one unit tall; a cloud is three puffs in a row', () => {
    const h = box(houseTemplate());
    expect(h.min.z).toBeCloseTo(0, 6); expect(h.max.z).toBeCloseTo(1, 6);
    const c = box(cloudTemplate());
    expect(c.max.x - c.min.x).toBeGreaterThan(2 * (c.max.y - c.min.y) * 0.9);
  });
});

describe('the board as a model', () => {
  const P7 = '871e0b214ffffff';
  const atoms: BoardAtom[] = [];
  for (let d8 = 0; d8 < 2; d8++) for (let d9 = 0; d9 <= 6; d9++) {
    const a = (d9 * Math.PI) / 3, r = d9 === 0 ? 0 : 350;
    atoms.push({ id: h3Child(h3Child(P7, d8)!, d9)!, x: d8 * 926 + r * Math.cos(a), y: r * Math.sin(a), pop: d8 === 0 ? 0 : 100, sharePct: d8 === 0 ? null : 90, elev: 400 + d9 });
  }
  const g = boardGrid(atoms)!;
  it('writes each prism once at the size the step ends on, top face in the data color', () => {
    const look = hexBoardLook({ hexBoard: { enabled: true, from: 9, resolution: 8 } });
    const scene = hexBoardScene({ prisms: boardInstances(g, apronCells(g, 0, 0), look, 9, 8), sideColor: look.sideColor, gap: look.gap });
    const mesh = scene.children[0] as THREE.Mesh, pos = mesh.geometry.getAttribute('position'), col = mesh.geometry.getAttribute('color');
    expect(scene.userData.prisms).toBe(2);
    expect(pos.count).toBe(2 * 54);
    const tops = new Set<string>();
    for (let i = 0; i < pos.count; i += 9) tops.add(`#${new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)).getHexString()}`);
    expect(tops).toEqual(new Set([NO_DATA_COLOR.toLowerCase(), CLASS_COLORS[2].toLowerCase()]));
    // y is up: nothing below the ground.
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) low = Math.min(low, pos.getY(i));
    expect(low).toBe(0);
  });
});

describe('the board shaders, read without a GPU', () => {
  const decl = (src: string, kw: string) => new Set([...src.matchAll(new RegExp(`${kw}\\s+(\\w+)\\s+([^;]+);`, 'g'))].flatMap((m) => m[2].split(',').map((n) => `${m[1]} ${n.trim()}`)));
  it('the fragment stages read only the varyings their vertex stages write, with the same types', () => {
    for (const [v, f] of [[PRISM_VERT, PRISM_FRAG], [PIECE_VERT, PIECE_FRAG]]) {
      const out = decl(v, 'varying');
      expect(out.size).toBeGreaterThan(0);
      for (const x of decl(f, 'varying')) expect(out.has(x), x).toBe(true);
    }
  });
  it('takes the derivative outside any branch (undefined inside one where a pixel quad spans two faces)', () => {
    for (const src of [PRISM_VERT, PRISM_FRAG, PIECE_VERT, PIECE_FRAG]) {
      const body = src.slice(Math.max(0, src.indexOf('void main()')));
      const b = body.indexOf('if (');
      for (const fn of ['fwidth(', 'dFdx(', 'dFdy(']) { const d = body.indexOf(fn); if (d >= 0 && b >= 0) expect(d).toBeLessThan(b); }
      const helpers = src.slice(0, Math.max(0, src.indexOf('void main()')));
      for (const fn of ['fwidth(', 'dFdx(', 'dFdy(', 'texture(']) expect(helpers.includes(fn)).toBe(false);
    }
  });
});
