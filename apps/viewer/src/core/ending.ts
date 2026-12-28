// The clip's ending in time: a reverse zoom from the last step's view to the whole planet (the crane / pull-back of
// the camera-movement rule, "from one person to the whole world"), a cross-fade into the end card's globe, which
// starts with the same orientation and size, then the hold: the ring of the 30 days comes in round it, the day's
// thumbnail fills its box, "Day N/30" fades in. Pure; loaded with the preview and the export only.
import { EASE, GLIDE } from './ease';
import { endingFlyRaw } from './story-ending';
import { maplibreGlobe, outlineOf, sphereOfOutline, zoomForOutline } from '@orizont3d/core/globe-camera';

type Cam = [number, number, number, number, number];

/** Seconds: the fly-out, the cross-fade into the end card, the hold, the step's cards going at the fly-out's
 *  start, the ring and the text coming in at the hold's start, the day's thumbnail filling its box once the ring
 *  is in. */
export const ENDING = { fly: 2.5, fade: 0.5, hold: 3, cardsOut: 0.5, ringIn: 0.6, textIn: 0.5, thumbAt: 0.3, thumbIn: 0.5 } as const;

/** Zoom levels above the landing over which the hand-over runs. From `from` to `to` above the landing. */
export const HANDOVER = { from: 0.9, to: 0.4 } as const;

/** The hand-over at the fly-out's progress k from zoom `fromZ` to the landing `landZ`: the end card's opacity, its
 *  globe's scale and the eased progress (its centre moves with the map's padding); `map`: the map's opacity, whole
 *  until the card is, then nothing (the card's disc covers its globe). The disc's size is the model's alone. */
export function handoverAt(k: number, fromZ: number, landZ: number, ease: (x: number) => number = EASE.inOut, globe?: { r0: number; c: number }, zoomNow?: number) {
  const e = ease(clamp01(k)), above = zoomNow !== undefined ? Math.max(0, zoomNow - landZ) : Math.max(0, (fromZ - landZ) * (1 - e));
  // The globe's apparent radius in perspective (globeZoom's model): the sphere's radius doubles a zoom level up,
  // its outline less than that, the nearer it stands to the camera (c = 1.5 heights); without the globe, 2 ** above.
  const scale = globe ? apparent(sphereOf(globe.r0, globe.c) * 2 ** above, globe.c) / globe.r0 : 2 ** above;
  const card = smooth((HANDOVER.from - above) / (HANDOVER.from - HANDOVER.to));
  const map = card >= 1 ? 0 : 1;
  return { card, map, scale, e };
}
/** The outline (px) of MapLibre's globe at `zoom` on a canvas `canvasH` tall at latitude
 *  `lat` (globeZoom read the other way), to set against the end card's disc. */
export function globeRadiusAt(zoom: number, canvasH: number, lat: number): number {
  return maplibreGlobe(zoom, lat, canvasH).outline;
}
/** The sphere's radius (px) whose outline is `r` px wide from a camera `c` px away (core/globe-camera.ts). */
const sphereOf = sphereOfOutline;
/** The outline (px) of a sphere of radius `R` seen from `c` px away (core/globe-camera.ts). */
const apparent = outlineOf;

/** 'fly': the reverse zoom, the cross-fade, the hold. 'cut': straight to the end card, the ring and the text still
 *  coming in (the split 9:16 export, whose map is a band). 'still' (reduced motion): the end card at once, nothing moving. */
export type EndingMode = 'fly' | 'cut' | 'still';

/** One frame of the ending: the fly-out's progress (0-1, null outside it), the step's cards (1 to 0), the end card's
 *  opacity over the map, the ring's, the text's and the thumbnail's arrival (0-1) and the seconds into the hold. */
export interface EndingFrame { fly: number | null; cards: number; card: number; ring: number; text: number; thumb: number; hold: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** A story's own fly-out in seconds
 *  (`clip.endingFly`), else the default (core/story-ending.ts). */
export const endingFlyOf = (story: { day?: number; place?: string; clip?: { endingFly?: number } }) => endingFlyRaw(story);
/** The fly-out's easing: one longer than ENDING.fly on the clip's GLIDE (off its key over a quarter, an even pace,
 *  onto the globe over a third, ease on the keys, constant speed between; peak 1.43 times the mean), the
 *  inertial in-out (peak 3 times) otherwise. */
export const endingEaseOf = (story: { day?: number; place?: string; clip?: { endingFly?: number } }) => (endingFlyRaw(story) > ENDING.fly ? GLIDE : EASE.inOut);

/** A 'cut' ending's own dissolve into the end card (`clip.endingFade`, seconds, at most 3); 0
 *  (every other story) keeps the plain cut. */
export const endingFadeOf = (story: { clip?: { ending?: string; endingFade?: number } }) => { const f = Number(story.clip?.endingFade); return story.clip?.ending === 'cut' && f > 0 ? Math.min(3, f) : 0; };

/** The ending's length: the fly-out and the cross-fade (only in 'fly'), a cut's dissolve (`fade`), then the hold. */
export const endingLength = (hold: number, mode: EndingMode, fly: number = ENDING.fly, fade = 0) => (mode === 'fly' ? fly + ENDING.fade : mode === 'cut' ? Math.max(0, fade) : 0) + hold;

/** The ending at `t` seconds into it, its fly-out `fly` seconds. */
export function endingAt(t: number, hold: number, mode: EndingMode, fly: number = ENDING.fly, fade = 0): EndingFrame {
  if (mode === 'still') return { fly: null, cards: 0, card: 1, ring: 1, text: 1, thumb: 1, hold: Math.min(t, hold) };
  const lead = mode === 'fly' ? fly + ENDING.fade : mode === 'cut' ? Math.max(0, fade) : 0;
  // A cut's dissolve: the end card over the city's last frame (its cards kept under it) on a smoothstep; the ring,
  // the text and the hold start after it.
  if (mode === 'cut' && t < lead) return { fly: null, cards: 1, card: smooth(t / lead), ring: 0, text: 0, thumb: 0, hold: 0 };
  const cards = mode === 'fly' ? 1 - smooth(t / ENDING.cardsOut) : 0;
  if (mode === 'fly' && t < fly) return { fly: clamp01(t / fly), cards, card: 0, ring: 0, text: 0, thumb: 0, hold: 0 };
  // The end card is whole by the landing (handoverAt); the half second after it a still beat on the globe.
  if (mode === 'fly' && t < lead) return { fly: null, cards: 0, card: 1, ring: 0, text: 0, thumb: 0, hold: 0 };
  const h = Math.min(Math.max(0, t - lead), hold);
  return { fly: null, cards: 0, card: 1, ring: smooth(h / ENDING.ringIn), text: smooth(h / ENDING.textIn), thumb: smooth((h - ENDING.thumbAt) / ENDING.thumbIn), hold: h };
}

/** The zoom at which MapLibre's globe shows `radiusPx` wide on a canvas `canvasH` tall, at latitude `lat`: its camera
 *  stands 1.5 heights from the centre point (field of view 36.87 degrees) and the globe's radius is
 *  worldSize / 2π / cos(lat) (getGlobeRadiusPixels), so the sphere's outline seen in perspective is a little smaller
 *  than that radius: r = cR / sqrt(c² + 2cR), solved for R (core/globe-camera.ts zoomForOutline, the one model). */
export function globeZoom(radiusPx: number, canvasH: number, lat: number): number {
  return zoomForOutline(radiusPx, canvasH, lat);
}

/** The map's padding that puts the centre point at `y` px from the canvas top (the end card's globe sits above the
 *  frame's middle). */
export function centreAt(y: number, canvasH: number, x?: number, canvasW?: number): { top: number; bottom: number; left: number; right: number } {
  const top = Math.max(0, 2 * y - canvasH), bottom = Math.max(0, canvasH - 2 * y);
  // And at `x` across when the map is wider than the clip's frame (the Play page: the map under the whole
  // window, the frame beside the panels), so the map's globe stands where the end card's does.
  const left = x === undefined || !canvasW ? 0 : Math.max(0, 2 * x - canvasW), right = x === undefined || !canvasW ? 0 : Math.max(0, canvasW - 2 * x);
  return { top, bottom, left, right };
}

/** The fly-out's camera at progress `k` (0-1): from the last step's view to the place, north up, looking straight
 *  down, at the globe's zoom; one move on the inertial ease (slow off, fast through the scales, slow landing). */
export function flyOutCam(from: Cam, to: [number, number, number], k: number, ease: (x: number) => number = EASE.inOut): Cam {
  const e = ease(clamp01(k));
  const db = ((0 - from[3] + 540) % 360) - 180;
  // The turn to north and the tilt down are done by TURN_BY of the move, so the map's globe stands as the end
  // card's (north up, straight down) through the hand-over, which runs over the move's last zoom level.
  const t = Math.min(1, e / TURN_BY);
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, from[2] + (to[2] - from[2]) * e, (from[3] + db * t + 360) % 360, from[4] * (1 - t)];
}
export const TURN_BY = 0.9;

/** The padding along the move: none at the start, the end card's at the landing (on the same ease). */
export function flyOutPadding(pad: { top: number; bottom: number; left?: number; right?: number }, k: number, ease: (x: number) => number = EASE.inOut, from?: { top?: number; bottom?: number; left?: number; right?: number }) {
  const e = ease(clamp01(k)), way = (a = 0, b = 0) => (a ? a + (b - a) * e : b * e);
  return { top: way(from?.top, pad.top), bottom: way(from?.bottom, pad.bottom), left: way(from?.left, pad.left), right: way(from?.right, pad.right) };
}
