// Conifers in miniature in the map's WebGL context: cones standing in the basemap's woods in view, rebuilt when the
// map comes to rest, each with a short flat shadow laid away from the real Sun. Soft diffuse light without outlines,
// as on a model railway; from zoom 13.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { CONES, scatter, shadowOf, treeAllowed, type Cone, type ConesLook } from '../core/cones';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { vectorSource } from '../map/streets';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aShade;
varying float vLight;
void main() {
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  // A soft light from high in the south-west, no outlines: the cone reads by its two halves.
  vLight = (0.78 + 0.22 * max(dot(n, normalize(vec3(-0.5, -0.6, 0.65))), 0.0)) * aShade;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vLight;
void main() { gl_FragColor = vec4(uColor * vLight, 1.0); }`;

/** Woods in the basemap (OpenMapTiles landcover / landuse classes). */
const WOOD = new Set(['wood', 'forest']);
const MIN_ZOOM = 13;

/** A low-poly round crown on a short trunk, height 1 (z up), radius ~0.45: an icosphere deformed by a fixed pattern. */
function roundCrown(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.45, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.12 * Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 7.7);
    p.setXYZ(i, x * k, y * k, z * k * 1.1);
  }
  g.translate(0, 0, 0.55);
  g.computeVertexNormals();
  const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.25, 5).rotateX(Math.PI / 2).translate(0, 0, 0.12);
  return mergeGeometries([g.toNonIndexed(), trunk.toNonIndexed()])!;
}

export class ConesLayer implements CustomLayerInterface {
  readonly id = 'three:cones';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private cones?: THREE.InstancedMesh;
  private shadows?: THREE.InstancedMesh;
  private list: (Cone & { x: number; y: number; z: number })[] = [];
  private uniforms = { uColor: { value: new THREE.Color(CONES.color) } };
  private coneMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms });
  private shadowMat = new THREE.MeshBasicMaterial({ color: '#1d2416', transparent: true, opacity: 0, depthWrite: false });
  private look: ConesLook;
  private sun = { azimuth: 180, altitude: 30 };
  private lastKey = '';

  constructor(look: ConesLook) { this.look = look; }

  setLook(look: ConesLook) {
    const again = look.spacing !== this.look.spacing || look.max !== this.look.max || look.height !== this.look.height || look.radius !== this.look.radius || look.shape !== this.look.shape || look.maxAltitude !== this.look.maxAltitude || look.maxSlope !== this.look.maxSlope;
    this.look = look;
    this.uniforms.uColor.value.set(look.color);
    if (again) { this.lastKey = ''; this.rebuild(); } else this.placeShadows();
    this.map?.triggerRepaint();
  }

  /** The real Sun at the clock's hour (degrees): the shadows turn and fade with it. */
  setSun(azimuth: number, altitude: number) {
    this.sun = { azimuth, altitude };
    this.placeShadows();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.uniforms.uColor.value.set(this.look.color);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    for (const m of [this.cones, this.shadows]) m?.geometry.dispose();
    this.coneMat.dispose(); this.shadowMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The cones in the woods in view (with a margin), nearest the centre first, up to `max`. */
  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    const src = vectorSource(m);
    if (!src || m.getZoom() < MIN_ZOOM) { if (this.cones) this.cones.visible = false; if (this.shadows) this.shadows.visible = false; return; }
    const c = m.getCenter();
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())}`;
    if (key === this.lastKey && this.cones) { this.cones.visible = true; if (this.shadows) this.shadows.visible = true; return; }
    this.lastKey = key;
    const b = m.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.15, padY = (b.getNorth() - b.getSouth()) * 0.15;
    const inView = (lng: number, lat: number) => lng > b.getWest() - padX && lng < b.getEast() + padX && lat > b.getSouth() - padY && lat < b.getNorth() + padY;
    const polys: number[][][][] = [];
    for (const layer of ['landcover', 'landuse']) {
      for (const f of finestFeatures(m, src, layer)) if (WOOD.has(String(f.properties?.class ?? ''))) polys.push(...(polygonsOf(f.geometry) as number[][][][]));
    }
    const look = this.look, elev = (lng: number, lat: number) => m.queryTerrainElevation?.([lng, lat]) ?? 0;
    const k = 111320 * Math.cos((c.lat * Math.PI) / 180);
    // The real terrain decides where a tree cannot stand (tree line, steep ground), when the look sets limits.
    const ground = look.maxAltitude > 0 || look.maxSlope > 0
      ? (lng: number, lat: number) => inView(lng, lat) && treeAllowed(elev(lng, lat), elev(lng + 10 / k, lat), elev(lng, lat + 10 / 110540), 10, look)
      : inView;
    const found = scatter(polys, this.look.spacing, c.lat, ground);
    const d2 = (t: Cone) => (t.lng - c.lng) ** 2 + (t.lat - c.lat) ** 2;
    found.sort((a, z) => d2(a) - d2(z));
    const toLocal = localFrame(c, this.origin);
    this.list = found.slice(0, this.look.max).map((t) => { const [x, y] = toLocal(t.lng, t.lat); return { ...t, x, y, z: m.queryTerrainElevation?.([t.lng, t.lat]) ?? 0 }; });
    this.build();
  };

  private build() {
    for (const x of [this.cones, this.shadows]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    const n = this.list.length;
    if (!n) { this.cones = this.shadows = undefined; this.map?.triggerRepaint(); return; }
    // A conifer, or a faceted round crown on its trunk, its vertices nudged so no two crowns look cut alike.
    const coneGeom = this.look.shape === 'round' ? roundCrown() : new THREE.ConeGeometry(1, 1, 7, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const shade = new Float32Array(n);
    this.cones = new THREE.InstancedMesh(coneGeom, this.coneMat, n);
    this.shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), this.shadowMat, n);
    const mtx = new THREE.Matrix4(), { radius, height } = this.look;
    this.list.forEach((t, i) => {
      this.cones!.setMatrixAt(i, mtx.makeTranslation(t.x, t.y, t.z).multiply(new THREE.Matrix4().makeScale(radius * t.scale, radius * t.scale, height * t.scale)));
      shade[i] = 0.86 + 0.28 * ((t.scale - 0.7) / 0.6);
    });
    coneGeom.setAttribute('aShade', new THREE.InstancedBufferAttribute(shade, 1));
    for (const x of [this.cones, this.shadows]) { x.frustumCulled = false; x.instanceMatrix.needsUpdate = true; this.scene.add(x); }
    this.placeShadows();
  }

  /** Each shadow: an ellipse from the foot outwards, `shadowLength` radii long, away from the Sun. */
  private placeShadows() {
    if (!this.shadows) return;
    const { radius, shadowLength, shadow } = this.look;
    const s = shadowOf(this.sun.azimuth, this.sun.altitude, 1);
    this.shadowMat.opacity = shadow * s.strength;
    this.shadows.visible = this.shadowMat.opacity > 0.01;
    const angle = Math.atan2(s.dy, s.dx), mtx = new THREE.Matrix4();
    this.list.forEach((t, i) => {
      const len = radius * t.scale * shadowLength, half = len / 2;
      this.shadows!.setMatrixAt(i, mtx.makeTranslation(t.x + s.dx * half, t.y + s.dy * half, t.z + 0.4)
        .multiply(new THREE.Matrix4().makeRotationZ(angle)).multiply(new THREE.Matrix4().makeScale(half + radius * t.scale * 0.3, radius * t.scale * 0.75, 1)));
    });
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.cones || !this.map || this.map.getZoom() < MIN_ZOOM) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
