// The sky: the star map on a sphere of 500 seen from inside, turned by 2 % of the camera's turn (a tiny parallax).
import { BackSide, Color, EquirectangularReflectionMapping, Mesh, MeshBasicMaterial, SphereGeometry, SRGBColorSpace, type Texture } from "three";
import type { FrameState, ScenePart } from "./frame";

export const STARS_URL = "./textures/starmap_4k.jpg";

/** The stars a little dimmer than the map's own brightness, behind the start globe: a factor on the star map (1 =
 *  as the file). The bloom takes only the brightest stars, fewer of them at this value. */
const STAR_BRIGHTNESS = 0.65;

export function createStars(raw: Texture): ScenePart & { mesh: Mesh } {
  const texture = raw.clone();
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  const geometry = new SphereGeometry(500, 64, 64);
  // The factor as linear values, as the first version set it (an array of three numbers).
  const material = new MeshBasicMaterial({ map: texture, side: BackSide, color: new Color().fromArray([STAR_BRIGHTNESS, STAR_BRIGHTNESS, STAR_BRIGHTNESS]) });
  const mesh = new Mesh(geometry, material);
  return {
    mesh,
    frame: ({ camera }: FrameState) => {
      mesh.rotation.y = camera.rotation.y * 0.02;
      mesh.rotation.x = camera.rotation.x * 0.02;
    },
    dispose: () => { geometry.dispose(); material.dispose(); texture.dispose(); },
  };
}
