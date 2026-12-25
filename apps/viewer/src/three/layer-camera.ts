// The camera of a Three.js custom layer on MapLibre's context: MapLibre's main matrix (world to clip), times the
// layer's own origin (its local metres to MapLibre's world), as the camera's projection; nothing else moves it.
import * as THREE from 'three';
import { depthMaterial, uvMaterial } from './debug-views';
import { MercatorCoordinate, type CustomRenderMethodInput, type LngLatLike } from 'maplibre-gl';

/** The matrix of the frame, written in place every call (a new matrix and a copied array per layer per frame
 *  were garbage at 60 fps). */
const VP = new THREE.Matrix4();

/** Sets the camera for this frame and gives back the matrix (projection x origin), valid until the next call. */
export function setLayerCamera(camera: THREE.Camera, args: CustomRenderMethodInput, origin: THREE.Matrix4): THREE.Matrix4 {
  const vp = VP.fromArray(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>).multiply(origin);
  camera.projectionMatrix.copy(vp);
  camera.projectionMatrixInverse.copy(vp).invert();
  return vp;
}

/** Lng/lat to a layer's local metres around `centre` (x east, y north; Mercator y grows southward, hence the flip). */
export type ToLocal = (lng: number, lat: number) => [number, number];

/**
 * The local frame around `centre`. With `origin`, also sets that matrix (local metres to MapLibre's world: a
 * translation to the centre, scaled by a Mercator metre there, y flipped), the layer's half of `setLayerCamera`.
 */
export function localFrame(centre: LngLatLike, origin?: THREE.Matrix4): ToLocal {
  const o = MercatorCoordinate.fromLngLat(centre, 0);
  const s = o.meterInMercatorCoordinateUnits();
  origin?.makeTranslation(o.x, o.y, 0).multiply(new THREE.Matrix4().makeScale(s, -s, s));
  return (lng, lat) => {
    const p = MercatorCoordinate.fromLngLat([lng, lat], 0);
    return [(p.x - o.x) / s, -(p.y - o.y) / s];
  };
}

/** The "how it's made" views: every Three.js layer drawn as its wireframe, its surface normals as colours, or one flat
 *  colour per layer; 'off' draws the layers as they are. MapLibre's own layers (the basemap) are not Three's and stay
 *  as they are. */
export type DebugView = 'off' | 'wireframe' | 'normals' | 'layers' | 'depth' | 'uv';
let debugView: DebugView = 'off';
const debugMaterials = new Map<string, THREE.Material>();
export function setDebugView(v: DebugView) { debugView = v; }
const LAYER_COLOURS = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45', '#fabed4'];
function debugMaterial(scene: THREE.Scene): THREE.Material | null {
  if (debugView === 'off') return null;
  const key = debugView === 'layers' ? `layers:${scene.uuid}` : debugView;
  let m = debugMaterials.get(key);
  if (!m) {
    let h = 0;
    for (let i = 0; i < scene.uuid.length; i++) h = (h * 31 + scene.uuid.charCodeAt(i)) >>> 0;
    m = debugView === 'wireframe' ? new THREE.MeshBasicMaterial({ color: '#7ff3ff', wireframe: true, transparent: true, opacity: 0.85 })
      : debugView === 'normals' ? new THREE.MeshNormalMaterial()
      : debugView === 'depth' ? depthMaterial()
      : debugView === 'uv' ? uvMaterial()
      : new THREE.MeshBasicMaterial({ color: LAYER_COLOURS[h % LAYER_COLOURS.length] });
    debugMaterials.set(key, m);
  }
  return m;
}

/** One frame of a layer: its camera, a clean GL state (MapLibre leaves its own, not Three's), then the scene drawn. */
export function drawLayer(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, args: CustomRenderMethodInput, origin: THREE.Matrix4) {
  setLayerCamera(camera, args, origin);
  renderer.resetState();
  const keep = scene.overrideMaterial;
  scene.overrideMaterial = debugMaterial(scene) ?? keep;
  renderer.render(scene, camera);
  scene.overrideMaterial = keep;
}
