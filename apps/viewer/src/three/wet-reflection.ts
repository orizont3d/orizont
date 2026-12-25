// The lights mirrored in the wet asphalt, as a planar reflection. After three.js's
// Reflector (examples/jsm/objects/Reflector.js, MIT, Copyright three.js authors; the `webgl_mirror` example): the scene
// is drawn once more from the view mirrored about the mirror's plane into a target, and the mirror's surface samples
// that target at each fragment's own place on the screen. See THIRD_PARTY.md.
// What is ours: his Reflector is a Mesh with its own PerspectiveCamera and material; a MapLibre custom layer has no
// camera of that kind (one projection matrix per frame, the map's), so the class cannot be used as it is. Here the
// mirrored view is the map's matrix times a reflection about the road's plane (z = the ground under the view), only
// the light meshes are drawn into it (the scenes and the layer of the selective bloom, three/bloom-layer.ts: lamps,
// vehicles' lights, lit windows, the ribbons), and the mirror's surface is the street surface's own asphalt shader
// (three/street-surface-layer.ts), which adds the reflection times its wetness (1 - roughness, as
// three/vehicle-lights.ts wetMirror). Nothing is drawn while fx.wetStreets is off.
import * as THREE from 'three';

/** The target the mirrored lights were drawn into this frame (null: none), read by the street surface. */
export const wetReflection: { texture: THREE.Texture | null; width: number; height: number; strength: number } = { texture: null, width: 1, height: 1, strength: 0 };

/** The reflection about the horizontal plane z = z0, in a layer's local metres: z -> 2 z0 - z. */
export function mirrorAbout(z0: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 2 * z0, 0, 0, 0, 1);
}

/** The share of the drawing buffer the reflection is drawn at (a rough mirror needs no more). */
export const REFLECTION_SCALE = 0.5;
/** The reflection's strength on a pool at a full look (fx.wetStreets.gain 0.7 gives 0.7 of it). */
export const REFLECTION_GAIN = 0.9;
