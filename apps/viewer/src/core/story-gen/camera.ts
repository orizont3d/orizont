// The cameras of a generated story (spec 4.3): only the step fields the app already plays (`cam`, `ease`, `hold`), no
// new camera code. The views come from the facts (`Fact.cam`, the approved stories' own cameras) and the place's
// camera; the seed only picks among the moves each beat allows (arrival, push-in, a short orbit, full / empty).
// A camera is [lng, lat, zoom, bearing, pitch], as in stories/*.json (tools/story-templates/new-story.mjs moveCam).
import type { Cam } from './fact';
import type { Rng } from './prng';

const r = (n: number, d: number) => Number(n.toFixed(d));
/** The camera written with fixed decimals (byte-identical output). */
export const tidy = (c: Cam): Cam => [r(c[0], 5), r(c[1], 5), r(c[2], 2), r(c[3], 1), r(c[4], 1)];

/** Never above 60 under zoom 13, never above 82 (the steepest approved camera). */
export const pitchCap = (zoom: number, pitch: number) => Math.max(0, Math.min(zoom < 13 ? 60 : 82, pitch));

export interface PlaceCam { center: [number, number]; camera: { zoom: number; pitch: number; bearing: number } }

/** Beat 1: wide on the place, pitch 45-55 (G11: the first step stands on its own), bearing from the seed (+-20). */
export function coverCam(place: PlaceCam, rng: Rng): Cam {
  const z = place.camera.zoom - 0.3;
  return [place.center[0], place.center[1], z, place.camera.bearing + rng.range(-20, 20, 1), Math.min(55, Math.max(45, rng.range(45, 55, 1)))];
}

/** Beat 2: the fact's camera one zoom level out. */
export function contextCam(hero: Cam): Cam {
  const z = hero[2] - 1;
  return [hero[0], hero[1], z, hero[3], pitchCap(z, hero[4])];
}

/** Beat 3: a slow push-in on the context camera: zoom +0.6..+1.0, pitch +5..+10. */
export function pushIn(ctx: Cam, rng: Rng): Cam {
  const z = ctx[2] + rng.range(0.6, 1.0);
  return [ctx[0], ctx[1], z, ctx[3], pitchCap(z, ctx[4] + rng.range(5, 10, 1))];
}

/** Beat 4: another frame of the same place: the comparison fact's own camera when it is a different view, else the
 *  climax camera turned by 20-40 degrees and a little wider. */
export function otherFrame(prev: Cam, own: Cam | null, rng: Rng, turn: 1 | -1): Cam {
  if (own && camChanged(prev, own)) return own.slice() as Cam;
  const z = prev[2] - rng.range(0.4, 0.8);
  return [prev[0], prev[1], z, prev[3] + turn * rng.range(20, 40, 1), pitchCap(z, prev[4])];
}

/** Beat 5: wide on the hero's layer. */
export function wideCam(hero: Cam): Cam {
  const z = hero[2] - 1.6;
  return [hero[0], hero[1], z, hero[3], pitchCap(z, Math.min(hero[4], 45))];
}

/** Beat 6: zoom out on the place (the globe is the clip's own fly-out, `clip.endingFly`). */
export function endCam(place: PlaceCam): Cam {
  const z = place.camera.zoom - 1.5;
  // bearing toward north: the clip's fly-out to the globe goes on turning the same way
  return [place.center[0], place.center[1], z, 0, pitchCap(z, Math.min(place.camera.pitch, 45))];
}

/** Metres between two centres (equirectangular; enough at a city's scale). */
export function metres(a: Cam, b: Cam): number {
  const k = Math.PI / 180, x = (b[0] - a[0]) * k * Math.cos(((a[1] + b[1]) / 2) * k), y = (b[1] - a[1]) * k;
  return Math.hypot(x, y) * 6_371_000;
}
/** The short-way turn in degrees from bearing a to bearing b, in (-180, 180]. */
export const turnOf = (a: number, b: number) => { const d = (((b - a) % 360) + 540) % 360 - 180; return d === -180 ? 180 : d; };

/** A visible camera change (gate G5): zoom by 0.3, bearing by 10 degrees, or the centre by 150 m. */
export const camChanged = (a: Cam, b: Cam) => Math.abs(b[2] - a[2]) >= 0.3 || Math.abs(turnOf(a[3], b[3])) >= 10 || metres(a, b) >= 150;

/** No turn above 90 degrees between two steps. Each bearing is written the short way from the one before and held to
 *  +-90 of it; the first stays. */
export function limitTurns(cams: Cam[]): Cam[] {
  const out: Cam[] = [];
  cams.forEach((c, i) => {
    if (!i) { out.push(c.slice() as Cam); return; }
    const prev = out[i - 1][3], d = Math.max(-89.5, Math.min(89.5, turnOf(prev, c[3])));
    out.push([c[0], c[1], c[2], prev + d, c[4]]);
  });
  // bearings back into [-180, 180] for the file, the turns unchanged
  return out.map((c) => [c[0], c[1], c[2], ((((c[3] + 180) % 360) + 360) % 360) - 180, c[4]] as Cam).map(tidy);
}

/** Motion problems of a story's cameras (gate G5): at least 4 steps whose camera differs from the step before, no turn
 *  above 90 degrees, no pitch above 60 under zoom 13, the first step's pitch at most 55. */
export function motionProblems(cams: Cam[]): string[] {
  const p: string[] = [];
  const changes = cams.slice(1).filter((c, i) => camChanged(cams[i], c)).length;
  if (changes < 4) p.push(`G5: ${changes} camera changes (at least 4)`);
  cams.forEach((c, i) => {
    if (i && Math.abs(turnOf(cams[i - 1][3], c[3])) > 90 + 1e-6) p.push(`G5: step ${i + 1} turns ${Math.abs(turnOf(cams[i - 1][3], c[3]))} degrees (at most 90)`);
    if (c[2] < 13 && c[4] > 60) p.push(`G5: step ${i + 1} pitch ${c[4]} under zoom 13`);
  });
  if (cams[0] && cams[0][4] > 55) p.push(`G11: the first step's pitch ${cams[0][4]} (at most 55)`);
  return p;
}
