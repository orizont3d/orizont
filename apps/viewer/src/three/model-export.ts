// The area as a 3D model: what the map has loaded within a circle, built in metres around its centre as named layers
// (Terrain, Buildings, Roads, Trees) and written as one GLB, ready for Blender, Unity, Unreal or three.js. glTF is
// Y-up: x east, y up, z south. Buildings stand on the terrain under their centre; unknown heights are 9 m and flagged
// in the node's extras. Pure geometry here; ui/ModelExport.tsx collects the features from the map.
import * as THREE from 'three';

export type XY = [number, number];
export interface ModelInput {
  radius: number;
  /** Terrain heights on an n x n grid over the square around the circle, row 0 = north; null without terrain. */
  terrain: { n: number; heights: number[] } | null;
  buildings: { rings: XY[][]; height: number; known: boolean; base: number }[];
  roads: XY[][];
  trees: { at: XY; base: number; height: number }[];
}

const toGl = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

function terrainMesh(t: NonNullable<ModelInput['terrain']>, radius: number, lowest: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2, t.n - 1, t.n - 1);
  // PlaneGeometry lies in x / y with row 0 at the top (north): heights go to its z, then the plane is laid down.
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setZ(i, (t.heights[i] ?? lowest) - lowest);
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#c8c2b4', roughness: 1 }));
  m.name = 'Terrain';
  return m;
}

function buildingMesh(b: ModelInput['buildings'][number], lowest: number, i: number): THREE.Mesh | null {
  const [outer, ...holes] = b.rings;
  if (!outer || outer.length < 4) return null;
  const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) if (h.length >= 4) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false });
  // Extruded along z from the ground plane (x east, y north): to glTF's y-up, standing on the base.
  g.rotateX(-Math.PI / 2);
  g.translate(0, b.base - lowest, 0);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: b.known ? '#f2efe9' : '#d9d4ca', roughness: 0.9 }));
  m.name = `building-${i}`;
  m.userData = { height_m: b.height, height_known: b.known };
  return m;
}

/** The scene, with the lowest ground at y = 0 and the circle's centre at the origin. */
export function buildModel(input: ModelInput): THREE.Scene {
  const scene = new THREE.Scene();
  const lowest = input.terrain ? Math.min(...input.terrain.heights.filter(Number.isFinite)) : 0;
  const group = (name: string) => { const g = new THREE.Group(); g.name = name; scene.add(g); return g; };
  if (input.terrain) group('Terrain').add(terrainMesh(input.terrain, input.radius, lowest));
  const bg = group('Buildings');
  input.buildings.forEach((b, i) => { const m = buildingMesh(b, lowest, i); if (m) bg.add(m); });
  if (input.roads.length) {
    const pts: THREE.Vector3[] = [];
    for (const line of input.roads) for (let i = 1; i < line.length; i++) pts.push(toGl(line[i - 1][0], line[i - 1][1], 0.3), toGl(line[i][0], line[i][1], 0.3));
    const roads = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#6b6b6b' }));
    roads.name = 'Roads (centre lines)';
    group('Roads').add(roads);
  }
  if (input.trees.length) {
    const tg = group('Trees');
    const cone = new THREE.ConeGeometry(1, 1, 8);
    cone.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: '#5f8f5a', roughness: 1 }), input.trees.length);
    const m4 = new THREE.Matrix4();
    input.trees.forEach((t, i) => {
      const crown = Math.max(1.5, t.height * 0.3);
      m4.compose(toGl(t.at[0], t.at[1], t.base - lowest), new THREE.Quaternion(), new THREE.Vector3(crown, t.height, crown));
      mesh.setMatrixAt(i, m4);
    });
    mesh.name = 'Trees (instances)';
    tg.add(mesh);
  }
  // The terrain's own heights put the roads and the trees' bases right where there is no terrain: flat at 0.
  scene.userData = { units: 'metres', up: 'y', origin: 'centre of the circle', lowest_ground_m: lowest, radius_m: input.radius };
  return scene;
}

/** The scene as a GLB (binary glTF). */
export async function toGlb(scene: THREE.Scene): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  return (await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true })) as ArrayBuffer;
}
