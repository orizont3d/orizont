// The Earth's surface: the day and the night textures blended on a soft terminator, smoothstep(-0.2, 0.2) on
// dot(N, L) with L the Sun of the moment (shaders/terminator.*; utils/sun.ts), the day texture at 0.25 under the city
// lights on the night side.
import { Mesh, Quaternion, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3, type Texture } from "three";
import { computeSunDirection } from "../utils/sun";
import { NIGHT_DAY_FILL } from "../utils/night";
import terminatorVertex from "../shaders/terminator.vert?raw";
import terminatorFragment from "../shaders/terminator.frag?raw";
import type { ScenePart } from "./frame";

const _sunWorldDir = new Vector3();
const _inverseQuaternion = new Quaternion();

/** `day`, `night`: the loaded textures, shared; their copies here are read as sRGB. */
export function createSurface(day: Texture, night: Texture): ScenePart & { mesh: Mesh } {
  const srgb = (t: Texture) => { const tex = t.clone(); tex.colorSpace = SRGBColorSpace; tex.needsUpdate = true; return tex; };
  const dayMap = srgb(day), nightMap = srgb(night);
  const lightDir = new Vector3(1, 0, 0);
  const material = new ShaderMaterial({
    vertexShader: terminatorVertex,
    fragmentShader: terminatorFragment,
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uLightDir: { value: lightDir },
      uNightDayFill: { value: NIGHT_DAY_FILL },
    },
  });
  const geometry = new SphereGeometry(1, 64, 64);
  const mesh = new Mesh(geometry, material);
  return {
    mesh,
    frame: () => {
      // The world-space Sun, turned into the globe's own frame.
      computeSunDirection(_sunWorldDir);
      _inverseQuaternion.copy(mesh.quaternion).invert();
      _sunWorldDir.applyQuaternion(_inverseQuaternion).normalize();
      lightDir.copy(_sunWorldDir);
    },
    dispose: () => { geometry.dispose(); material.dispose(); dayMap.dispose(); nightMap.dispose(); },
  };
}
