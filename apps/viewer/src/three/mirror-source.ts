// A Three layer that can be drawn into the water's mirror by the reflection layer (three/reflection-layer.ts
// prerender), with the frame's matrix reflected in the water's plane. The layer keeps its own scene, origin and clock;
// here only the contract and the one drawing helper, which turns every material's faces round for the pass (a
// reflection flips the winding: three culls by the object's own matrix, not the camera's, so without this the mirror
// would show the back faces; the oblique clip plane of three's Reflector is not needed, a tree on the bank mirrors
// wholly under the surface). The target, its clear and the depth buffer are the reflection layer's: the mirrored sky
// is already in it, the facades too; what is drawn here depth-tests against them.
import * as THREE from 'three';

export interface MirrorSource {
  /** Draw the layer's scene mirrored, into whatever target is bound: `vpMirror` is MapLibre's main matrix times the
   *  reflection in the water's plane (in MapLibre's world), to be multiplied by the layer's own origin. */
  drawMirror(renderer: THREE.WebGLRenderer, vpMirror: THREE.Matrix4): void;
}

export const isMirrorSource = (x: unknown): x is MirrorSource => !!x && typeof (x as MirrorSource).drawMirror === 'function';

const swapped: THREE.Material[] = [];
function flipSides(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      if (mat.side === THREE.DoubleSide || swapped.includes(mat)) continue;
      mat.side = mat.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide;
      swapped.push(mat);
    }
  });
}
function restoreSides() {
  for (const mat of swapped) mat.side = mat.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide;
  swapped.length = 0;
}

/** One mirrored draw of `scene`: the camera's projection = `vpMirror` x `origin` (as three/layer-camera.ts
 *  setLayerCamera, with the reflection in between), the faces turned round for the pass and put back after. Into the
 *  target the caller bound, over what it holds (no clear, no reset: the state is three's own from the draw before;
 *  a resetState here would forget the bound target and the render would clear the sky and the facades away). */
export function drawMirrored(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, vpMirror: THREE.Matrix4, origin: THREE.Matrix4) {
  camera.projectionMatrix.copy(vpMirror).multiply(origin);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const clear = renderer.autoClear;
  flipSides(scene);
  try {
    renderer.autoClear = false;
    renderer.render(scene, camera);
  } finally {
    renderer.autoClear = clear;
    restoreSides();
  }
}
