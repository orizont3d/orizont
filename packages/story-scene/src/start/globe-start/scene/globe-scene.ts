// The start globe scene, one builder for the start globe (engine.ts, live) and for the clip's ending (still.ts, one
// frame off screen), so the ending shows the same scene, not a copy of it: the lights, the star background, the globe
// (surface, clouds, atmosphere), our cities, our halo. The camera, the effects, the controls and the page's own parts
// stay with each caller. Made in the first version's order (the lights and the cities at once; the sky and the globe
// when their textures are in, each on its own), so the see-through parts draw in the same order.
import * as THREE from "three";
import { createLighting } from "./lighting";
import { createStars, STARS_URL } from "./stars";
import { cloudsUrl } from "./clouds";
import { createGlobe, DAY_URL, globeCloudsOn, NIGHT_URL } from "./globe";
import { loadTexture } from "./textures";
import { createHalo, oldHaloOn, type Halo } from "../halo";
import { createCityMarkers, markersKey, type CityMarkerOptions, type CityMarkers } from "../city-markers";
import type { FrameState, ScenePart } from "./frame";

/** The parts whose textures load: the still waits for both; the start's poster goes when the globe is in. */
export type SceneLoadedPart = "sky" | "globe";

export interface GlobeSceneOptions extends CityMarkerOptions {
  /** The clouds' moment in seconds, for a still (clouds.ts); none on the live globe. */
  cloudsAt?: number;
  onLoaded?: (part: SceneLoadedPart) => void;
}

export interface GlobeScene {
  scene: THREE.Scene;
  /** Drawn after the effects (null with halo=0 in the link). */
  halo: Halo | null;
  markers(): CityMarkers;
  /** New cities or look: the markers made again only when they differ. */
  setMarkers(o: CityMarkerOptions): void;
  /** The frame's work before the camera's own (the lights, the pulses, the names), then after it (the sky, the globe). */
  frameFirst(f: FrameState): void;
  frameLast(f: FrameState): void;
  /** Resolves when both the sky and the globe are in; rejects as soon as one of their pictures cannot load. */
  loaded: Promise<void>;
  dispose(): void;
}

export function createGlobeScene(o: GlobeSceneOptions): GlobeScene {
  const scene = new THREE.Scene();
  const lighting = createLighting(scene);
  let markerOptions: CityMarkerOptions = o;
  let key = markersKey(o);
  let markers = createCityMarkers(scene, o);
  const halo = oldHaloOn() ? createHalo() : null;
  // The sky and the globe, in the order their textures come in.
  const late: ScenePart[] = [];
  let gone = false;
  // Resolved once both parts are in; a texture that fails leaves the poster in charge.
  let resolveLoaded = () => {}, rejectLoaded = (_e: unknown) => {};
  const loaded = new Promise<void>((r, no) => { resolveLoaded = r; rejectLoaded = no; });
  loaded.catch(() => undefined);   // a caller that does not wait for it
  let parts = 0;
  const done = (part: SceneLoadedPart) => { o.onLoaded?.(part); if (++parts === 2) resolveLoaded(); };
  const failed = (part: SceneLoadedPart) => (e: unknown) => { if (!gone) console.warn(`start globe: the ${part} textures did not load`, e); rejectLoaded(new Error(`the ${part} textures did not load`)); };
  loadTexture(STARS_URL).then((tex) => {
    if (gone) return;
    const stars = createStars(tex);
    scene.add(stars.mesh);
    late.push(stars);
    done("sky");
  }).catch(failed("sky"));
  Promise.all([loadTexture(DAY_URL), loadTexture(NIGHT_URL), globeCloudsOn() ? loadTexture(cloudsUrl()) : Promise.resolve(null)]).then(([day, night, clouds]) => {
    if (gone) return;
    const g = createGlobe(day, night, clouds, o.cloudsAt);
    scene.add(g.group);
    late.push(g);
    done("globe");
  }).catch(failed("globe"));
  return {
    scene,
    halo,
    markers: () => markers,
    setMarkers: (next) => {
      const k = markersKey(next);
      if (k === key) return;
      markers.dispose();
      markerOptions = next;
      key = k;
      markers = createCityMarkers(scene, markerOptions);
    },
    frameFirst: (f) => { lighting.frame?.(f); markers.frame(f); },
    frameLast: (f) => { for (const p of late) p.frame?.(f); },
    loaded,
    dispose: () => {
      gone = true;
      lighting.dispose();
      markers.dispose();
      for (const p of late) p.dispose();
      halo?.dispose();
    },
  };
}
