// The start globe at 30 frames a second: its animations (the stars, the clouds, the pulsing
// markers) ask for the next frame here instead of calling triggerRepaint every frame, so an integrated GPU draws the
// two full-screen sphere shaders half as often. One timer per map; the video export drives its own frames.
import type { Map as MLMap } from 'maplibre-gl';
import { exporting } from '../core/anim-clock';

export const FRAME_MS = 1000 / 30;
const pending = new WeakMap<MLMap, ReturnType<typeof setTimeout>>();

/** The next frame of an animation, at most every FRAME_MS. */
export function nextFrame(m: MLMap | undefined) {
  if (!m) return;
  if (exporting()) { m.triggerRepaint(); return; }
  if (pending.has(m)) return;
  pending.set(m, globalThis.setTimeout(() => { pending.delete(m); m.triggerRepaint(); }, FRAME_MS));
}

/** True when an animation drawn every frame should skip this one (less than FRAME_MS since its last). */
export function tooSoon(last: number, nowS: number) {
  return !exporting() && last >= 0 && (nowS - last) * 1000 < FRAME_MS - 1;
}
