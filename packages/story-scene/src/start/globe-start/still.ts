// The start globe scene as one still frame, off screen, for the clip's ending (ui/end-card-draw.ts): the start globe's
// own scene (scene/globe-scene.ts: the sky, the globe with its clouds, atmosphere and halo, the cities) through the
// same effects, in a WebGL context of its own, gone once the frame is read. Its camera at 60 degrees on the place,
// north up, at the distance that shows the globe `radiusPx` wide (the fly-out lands MapLibre's globe at that size),
// its centre `cy` px down the frame; the Sun and the clouds of the clip's moment, as only=map&still=1 at that `w`. The
// cities' names are not in the scene (on the start they are buttons over it): their places come back with the frame.
import * as THREE from "three";
import { END_FLARE_AT } from "./city-markers";
import { createGlobeScene } from "./scene/globe-scene";
import { createEffects } from "./scene/effects";
import type { FrameState } from "./scene/frame";
import { stillCamera, stillLabels, type StillLabel, type StillOptions } from "./still-camera";
import { withGlobeMoment } from "./utils/sun";
import { END_SERIAL_FLAG } from "@orizont3d/viewer/core/end-prep-serial";

/** The frame, or null when it cannot be made (no WebGL, a texture that does not load within `timeoutMs`). */
export async function globeStill(o: StillOptions, timeoutMs = 20000): Promise<{ image: OffscreenCanvas; labels: StillLabel[] } | null> {
  const width = Math.round(o.width), height = Math.round(o.height);
  // The canvas at the frame's size and on the page (out of sight) until the frame is read: a bare 300 x 150 canvas off
  // the page lost its context at once in the export.
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  canvas.style.cssText = `position: fixed; left: -${width + 100}px; top: 0; width: ${width}px; height: ${height}px; pointer-events: none;`;
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const cam = stillCamera({ ...o, width, height });
  let renderer: THREE.WebGLRenderer | null = null;
  let world: ReturnType<typeof createGlobeScene> | null = null;
  let effects: ReturnType<typeof createEffects> | null = null;
  let lost = false;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance", antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height);
    world = createGlobeScene({ cities: o.cities, labels: { current: new Map() }, accent: o.accent, flareAt: END_FLARE_AT, focus: o.focus, cloudsAt: o.when.getTime() / 1000 });
    effects = createEffects(renderer, world.scene, cam);
    effects.setSize(width, height);
    let timer = 0;
    const late = new Promise<"late">((resolve) => { timer = window.setTimeout(() => resolve("late"), timeoutMs); });
    const got = await Promise.race([world.loaded, late]);
    window.clearTimeout(timer);
    if (got === "late") { console.warn(`export: the end card globe still: its sky and globe did not load in ${timeoutMs / 1000} s`); return null; }
    // A few frames: the textures go to the GPU and the effects settle on the first; the scene holds still after.
    const r = renderer, w = world, fx = effects;
    const f: FrameState = { camera: cam, size: { width, height }, elapsed: 0, delta: 0 };
    withGlobeMoment(o.when, () => {
      for (let i = 0; i < 3; i++) {
        const t = i / 60;
        f.delta = t - f.elapsed; f.elapsed = t;
        w.frameFirst(f); w.frameLast(f);
        fx.render(f.delta);
        w.halo?.render(r, cam);
      }
    });
    const image = new OffscreenCanvas(width, height);
    image.getContext("2d")!.drawImage(canvas, 0, 0);
    // With `?f=end-serial` (core/end-prep-serial.ts): the context goes as soon as the frame is read, before
    // the clip's overlay makes its own.
    if (END_SERIAL_FLAG.enabled) { renderer.forceContextLoss(); lost = true; }
    return { image, labels: stillLabels(cam, { ...o, width, height }) };
  } catch (e) {
    console.warn("export: the end card globe still failed", e);
    return null;
  } finally {
    world?.dispose();
    effects?.dispose();
    if (renderer) { renderer.dispose(); if (!lost) renderer.forceContextLoss(); }
    canvas.remove();
  }
}
