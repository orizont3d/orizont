// The globe group: the surface, the clouds and the atmosphere, still (no spin of its own, no clouds parallax).
import { Group, type Texture } from "three";
import { createAtmosphere } from "./atmosphere";
import { createClouds } from "./clouds";
import { createSurface } from "./surface";
import { startCloudsOn } from "@orizont3d/viewer/core/start-credit";
import type { FrameState, ScenePart } from "./frame";

export const DAY_URL = "./textures/day.jpg";
export const NIGHT_URL = "./textures/night.jpg";

/** No clouds in the public build until their texture has a source (core/start-credit.ts). */
export const globeCloudsOn = () => startCloudsOn();

/** `clouds`: the cloud map, or null when the clouds are off. `cloudsAt`: the clouds' moment for a still (the clip's
 *  ending, globe-scene.ts). Made in the first version's order: the surface, the clouds, the atmosphere. */
export function createGlobe(day: Texture, night: Texture, clouds: Texture | null, cloudsAt?: number): ScenePart & { group: Group } {
  const group = new Group();
  const surface = createSurface(day, night);
  const cloudShell = clouds ? createClouds(clouds, { at: cloudsAt }) : null;
  const atmosphere = createAtmosphere();
  group.add(surface.mesh);
  if (cloudShell) group.add(cloudShell.mesh);
  group.add(atmosphere.mesh);
  const parts: ScenePart[] = [surface, ...(cloudShell ? [cloudShell] : []), atmosphere];
  return {
    group,
    frame: (f: FrameState) => { for (const p of parts) p.frame?.(f); },
    dispose: () => { for (const p of parts) p.dispose(); },
  };
}
