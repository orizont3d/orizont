// The atmosphere: a back-side shell at 1.03 with a fresnel^4 rim (shaders/atmosphere.*).
import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import atmosphereVertex from "../shaders/atmosphere.vert?raw";
import atmosphereFragment from "../shaders/atmosphere.frag?raw";
import type { FrameState, ScenePart } from "./frame";

export function createAtmosphere(radius = 1.03): ScenePart & { mesh: Mesh } {
  const material = new ShaderMaterial({
    vertexShader: atmosphereVertex,
    fragmentShader: atmosphereFragment,
    side: BackSide,
    transparent: true,
    depthWrite: false, // Prevents z-clipping with the globe
    uniforms: {
      uCameraPos: { value: new Vector3() },
    },
  });
  const geometry = new SphereGeometry(1, 64, 64);
  const mesh = new Mesh(geometry, material);
  mesh.scale.setScalar(radius);
  return {
    mesh,
    // The camera's position, copied into the uniform without a new object.
    frame: (f: FrameState) => { material.uniforms.uCameraPos.value.copy(f.camera.position); },
    dispose: () => { geometry.dispose(); material.dispose(); },
  };
}
