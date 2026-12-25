// Realism: the five Cluj species grow (lite and full), deterministically, their crowns shaded as volumes.
import { describe, expect, it } from 'vitest';
import { crownNormals, growArrays, PRESETS } from './grow';
import { barkColour, leafColour, SPECIES, SPECIES_NAMES } from './species';

const tris = (g: { position: Float32Array; index: ArrayLike<number> | null }) => (g.index ? g.index.length : g.position.length / 3) / 3;

describe('Cluj species (three/trees/species.ts)', () => {
  it('has the five species as presets', () => {
    expect(SPECIES_NAMES).toEqual(['tei', 'artar', 'castan', 'mesteacan', 'plop', 'carpen', 'stejar', 'salcam']);
    for (const n of SPECIES_NAMES) expect(PRESETS[n]).toBeTruthy();
  });
  it('grows each species, the same arrays from the same seed, full heavier than lite', () => {
    const rows: string[] = [];
    for (const n of SPECIES_NAMES) {
      const lite = growArrays(n, 8), full = growArrays(n, 8, 'full');
      expect(Array.from(growArrays(n, 8).bark.position.slice(0, 30))).toEqual(Array.from(lite.bark.position.slice(0, 30)));
      expect(tris(full.bark) + tris(full.leaves)).toBeGreaterThan(tris(lite.bark) + tris(lite.leaves));
      expect(full.leaves.ao?.length).toBe(full.leaves.position.length / 3);
      rows.push(`${n}: lite ${tris(lite.bark)}+${tris(lite.leaves)} tri, full ${tris(full.bark)}+${tris(full.leaves)} tri`);
    }
    console.log(rows.join('\n'));
  });
  it('the poplar is narrower than the chestnut (its habit)', () => {
    const w = (n: string) => { const p = growArrays(n, 8).leaves.position; let m = 0; for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.hypot(p[i], p[i + 1])); return m; };
    expect(w('plop')).toBeLessThan(w('castan') * 0.7);
  });
  it('crown normals point out of the crown and up, unit length; ao in [0.4, 1]', () => {
    const g = { position: new Float32Array([1, 0, 0.5, -1, 0, 0.5, 0, 0, 1, 0, 0, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: null, index: null } as Parameters<typeof crownNormals>[0];
    crownNormals(g);
    expect(g.normal![0]).toBeGreaterThan(0.5); expect(g.normal![3]).toBeLessThan(-0.5);
    for (let i = 0; i < 4; i++) expect(Math.hypot(g.normal![i * 3], g.normal![i * 3 + 1], g.normal![i * 3 + 2])).toBeCloseTo(1, 5);
    for (const a of g.ao!) { expect(a).toBeGreaterThanOrEqual(0.4); expect(a).toBeLessThanOrEqual(1); }
  });
  it('the season turns the leaves from summer to autumn, the birch bark stays light', () => {
    const s = SPECIES.artar, summer = leafColour(s, 0, 0.5, 1), autumn = leafColour(s, 1, 0.5, 1);
    expect(autumn[0]).toBeGreaterThan(summer[0] + 0.2);
    expect(barkColour(SPECIES.mesteacan, 1)[0]).toBeGreaterThan(0.75);
  });
});

describe('the tree layer with species', async () => {
  const { EzTreesLayer } = await import('../ez-trees-layer');
  const { STREET_TREES } = await import('../../core/ez-trees');
  const look = { ...STREET_TREES, enabled: true, variants: ['tei', 'mesteacan'], autumn: 0.7, light: 'scene' as const };
  const trees = Array.from({ length: 6 }, (_, i) => ({ lng: 23.54 + i * 1e-4, lat: 46.76, variant: i % 2, h: 12, rot: i }));
  it('colours each tree on its instances (one material pair for every species), a birch bark light', () => {
    const l = new EzTreesLayer('w3', trees, look) as unknown as { meshes: import('three').InstancedMesh[]; stats(): { draws: number } };
    expect(l.meshes.length).toBe(4);
    expect(new Set(l.meshes.map((m) => m.material)).size).toBe(2);
    const birchBark = l.meshes[2].instanceColor!.array as Float32Array;
    expect(birchBark[0]).toBeGreaterThan(0.4);
    expect((l.meshes[0].instanceColor!.array as Float32Array)[0]).toBeLessThan(0.2);
  });
  it('a low sun is warm and low, a high one whiter; under the horizon no direct light', () => {
    const l = new EzTreesLayer('w3b', trees, look) as unknown as { sunLight(a: number, b: number): void; sun: import('three').DirectionalLight };
    l.sunLight(240, 3); const low = l.sun.color.clone(), lowZ = l.sun.position.z;
    l.sunLight(180, 40);
    expect(low.r / low.b).toBeGreaterThan(l.sun.color.r / l.sun.color.b);
    expect(lowZ).toBeLessThan(l.sun.position.z);
    l.sunLight(240, -5); expect(l.sun.intensity).toBe(0);
  });
});
