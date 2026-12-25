import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildModel, toGlb } from './model-export';

const square = (cx: number, cy: number, h: number): [number, number][] => [[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h], [cx - h, cy - h]];

describe('the area as a 3D model', () => {
  const scene = buildModel({
    radius: 100,
    terrain: { n: 3, heights: [10, 10, 10, 12, 12, 12, 14, 14, 14] },
    buildings: [{ rings: [square(20, 40, 5)], height: 30, known: true, base: 12 }, { rings: [square(-30, -30, 4)], height: 9, known: false, base: 13 }],
    roads: [[[-50, 0], [50, 0]]],
    trees: [{ at: [10, -10], base: 12, height: 8 }],
  });

  it('has the named layers, in metres, the lowest ground at 0', () => {
    expect(scene.children.map((c) => c.name)).toEqual(['Terrain', 'Buildings', 'Roads', 'Trees']);
    expect(scene.userData.lowest_ground_m).toBe(10);
    const b = new THREE.Box3().setFromObject(scene.getObjectByName('building-0')!);
    // 30 m tall from its base 2 m above the lowest ground; north of the centre = negative z (glTF y-up).
    expect(b.min.y).toBeCloseTo(2, 6); expect(b.max.y).toBeCloseTo(32, 6);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(-40, 6);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(20, 6);
    expect(scene.getObjectByName('building-1')!.userData.height_known).toBe(false);
  });

  it('lays the terrain north up', () => {
    const t = new THREE.Box3().setFromObject(scene.getObjectByName('Terrain')!);
    expect(t.max.y).toBeCloseTo(4, 6);
    expect(t.max.x - t.min.x).toBeCloseTo(200, 6);
  });

  it('writes a GLB', async () => {
    // Node has Blob but no FileReader: the few lines the exporter uses.
    if (!('FileReader' in globalThis)) {
      (globalThis as Record<string, unknown>).FileReader = class {
        result: unknown = null; onloadend: (() => void) | null = null; onload: (() => void) | null = null;
        readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then((r) => { this.result = r; this.onload?.(); this.onloadend?.(); }); }
        readAsDataURL(b: Blob) { void b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onload?.(); this.onloadend?.(); }); }
      };
    }
    const glb = await toGlb(scene);
    const head = new Uint8Array(glb.slice(0, 4));
    expect(String.fromCharCode(...head)).toBe('glTF');
    expect(glb.byteLength).toBeGreaterThan(1000);
  });
});
