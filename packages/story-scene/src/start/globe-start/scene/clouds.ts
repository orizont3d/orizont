// The clouds: the RGBA cloud map on a shell at 1.01, opacity 0.4, a standard material lit by the Sun, turning slowly.
import { Mesh, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, Vector3, type Texture } from "three";
// The night clouds as a child of this shell, so they turn with it.
import { createNightClouds, nightCloudsOn } from "../night-clouds";
import { earthTex, earthTexture } from "@orizont3d/viewer/core/earth-textures";
import { frozen } from "../utils/frozen";
import { prefersReducedMotion } from "@orizont3d/viewer/core/motion";
import { computeSunDirection, getGlobeMoment } from "../utils/sun";
import { NIGHT_CLOUD_HI, NIGHT_CLOUD_LO, NIGHT_EDGE_DAY, NIGHT_EDGE_NIGHT } from "../utils/night";
import type { ScenePart } from "./frame";

/** The cloud map. ?v: a version mark, so a tab never keeps an older copy of the file from its cache.
 *  ?earthtex=nasa: the public-domain NASA stand-in (core/earth-textures); without it the file as before. */
export const cloudsUrl = () => (earthTex() === "nasa" ? `./${earthTexture("clouds")}` : "./textures/clouds.png?v=e851462");

/** `at`: a still's moment in seconds (the clip's ending): the shell's angle at it, as only=map&still=1 at that w. */
export function createClouds(cloudMap: Texture, { radius = 1.01, speed = 0.003, at: stillAt }: { radius?: number; speed?: number; at?: number } = {}): ScenePart & { mesh: Mesh } {
  // The map is read as sRGB (as a standard material's colour map is), here and by the night clouds.
  cloudMap.colorSpace = SRGBColorSpace;
  // On the night side only, the cloud alpha is opacity x threshold(alpha), so the texture's floor (a grey veil) goes
  // and the clouds are distinct patches; the day side is the stock material. The Sun is the world-space one of the
  // globe (utils/sun), the normal the shell's world normal.
  const uSun = { value: new Vector3(1, 0, 0) };
  const material = new MeshStandardMaterial({ map: cloudMap, transparent: true, opacity: 0.4, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNightSun = uSun;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vNightN;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vNightN = normalize(mat3(modelMatrix) * normal);");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 uNightSun;\nvarying vec3 vNightN;\nvoid main() {")
      .replace("#include <map_fragment>", `#include <map_fragment>
  {
    float nw = smoothstep(${NIGHT_EDGE_DAY.toFixed(2)}, ${NIGHT_EDGE_NIGHT.toFixed(2)}, dot(normalize(vNightN), normalize(uNightSun)));
    float ta = texture2D(map, vMapUv).a;
    diffuseColor.a = mix(diffuseColor.a, opacity * smoothstep(${NIGHT_CLOUD_LO.toFixed(2)}, ${NIGHT_CLOUD_HI.toFixed(2)}, ta), nw);
  }`);
  };
  const geometry = new SphereGeometry(1, 64, 64);
  // The night clouds are made first, as before (their draw order among the see-through parts follows).
  const night = nightCloudsOn() ? createNightClouds(cloudMap) : null;
  const mesh = new Mesh(geometry, material);
  mesh.scale.setScalar(radius);
  if (night) mesh.add(night.mesh);
  // The shell's angle is a function of the moment, not of the time since the page loaded, so two tabs (the start and
  // only=map) at the same moment show the same clouds: the moment of the link (w) plus the seconds since load, now
  // without w; with still=1 the moment alone (a capture holds). Under reduced motion they hold where they were at
  // load, as the globe's turn and the cities' flares stop.
  const t0 = performance.now(), loadAt = Date.now() / 1000;
  return {
    mesh,
    frame: () => {
      night?.frame();
      // Without w the moment is now, read every frame; with w it is the link's moment and the time runs on from the load.
      const linked = new URLSearchParams(location.search).has("w");
      const held = frozen() || prefersReducedMotion();
      const since = held ? 0 : (performance.now() - t0) / 1000;
      const at = stillAt ?? (linked ? getGlobeMoment().getTime() / 1000 + since : frozen() ? getGlobeMoment().getTime() / 1000 : held ? loadAt : Date.now() / 1000);
      mesh.rotation.y = (at * speed) % (2 * Math.PI);
      computeSunDirection(uSun.value);
    },
    dispose: () => { night?.dispose(); geometry.dispose(); material.dispose(); },
  };
}
