// The Sun's light: a directional light 10 units out along the Sun of the moment, aimed at the globe's centre, and the
// ambient light at 0.3 (only the clouds' standard material takes them).
import { AmbientLight, DirectionalLight, Object3D, Vector3, type Scene } from "three";
import { computeSunDirection } from "../utils/sun";
import type { ScenePart } from "./frame";

const SUN_DISTANCE = 10;
const _sunDir = new Vector3();

export function createLighting(scene: Scene): ScenePart {
  const ambient = new AmbientLight(0xffffff, 0.3);
  const light = new DirectionalLight(0xffffff, 1.2);
  const target = new Object3D();
  scene.add(ambient, light, target);
  return {
    frame: () => {
      computeSunDirection(_sunDir);
      light.position.copy(_sunDir).multiplyScalar(SUN_DISTANCE);
      target.position.set(0, 0, 0);
      light.target = target;
      light.target.updateMatrixWorld();
    },
    dispose: () => { scene.remove(ambient, light, target); light.dispose(); ambient.dispose(); },
  };
}
