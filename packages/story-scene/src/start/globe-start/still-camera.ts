// The still's camera (still.ts, the clip's ending): the start globe's own (60 degrees) on the place, at the distance
// that shows the globe at the ending's size, and where the cities' dots fall on its frame. Pure geometry, no WebGL.
import { PerspectiveCamera } from "three";
import { seenOverGlobe, type HomeCity } from "./city-markers";
import { latLngToVector3 } from "./utils/coordinates";

/** The start globe's field of view (engine.ts). */
const FOV = 60;

export interface StillOptions {
  /** The frame's size in pixels. */
  width: number;
  height: number;
  when: Date;
  lng: number;
  lat: number;
  /** The globe's radius on the frame, px, and its centre's distance from the top. */
  radiusPx: number;
  cy: number;
  cities: HomeCity[];
  /** The city drawn brighter (the clip's own place). */
  focus?: string;
  accent?: string;
}

/** A city's name on the frame: where its dot is, px (only the cities seen, not behind the globe). */
export interface StillLabel { id: string; name: string; x: number; y: number; focus: boolean }

/** The camera's distance (globe radii) that shows the unit globe `radiusPx` wide on a frame `height` px tall: the
 *  sphere's outline seen from d subtends asin(1/d), drawn at tan of it over tan(fov/2) of the half height. */
export function stillDistance(radiusPx: number, height: number, fov = FOV): number {
  const t = (radiusPx / (height / 2)) * Math.tan(((fov / 2) * Math.PI) / 180);
  return Math.sqrt(1 + t * t) / t;
}

/** The scene's camera for a still: on the place, north up, the globe's centre `cy` px down the frame. */
export function stillCamera(o: Pick<StillOptions, "width" | "height" | "lng" | "lat" | "radiusPx" | "cy">): PerspectiveCamera {
  const cam = new PerspectiveCamera(FOV, o.width / o.height, 0.1, 1000);
  latLngToVector3(o.lat, o.lng, stillDistance(o.radiusPx, o.height), cam.position);
  cam.up.set(0, 1, 0);
  cam.lookAt(0, 0, 0);
  // The picture moved, not the camera (as free-space-view.ts): the globe's centre from the middle up to cy.
  cam.setViewOffset(o.width, o.height, 0, o.height / 2 - o.cy, o.width, o.height);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

/** Where each city's dot falls on the frame, the ones behind the globe left out (CityMarkers' own test). */
export function stillLabels(cam: PerspectiveCamera, o: Pick<StillOptions, "width" | "height" | "cities" | "focus">): StillLabel[] {
  const out: StillLabel[] = [];
  for (const c of o.cities) {
    const at = latLngToVector3(c.lat, c.lng, 1.01);
    if (!seenOverGlobe(at, cam.position)) continue;
    const p = at.clone().project(cam);
    out.push({ id: c.id, name: c.name, x: ((p.x + 1) / 2) * o.width, y: ((1 - p.y) / 2) * o.height, focus: c.id === o.focus });
  }
  return out;
}
