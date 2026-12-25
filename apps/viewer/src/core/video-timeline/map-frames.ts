import { type DataSlot } from './data-lane';
import { FADE, window_ } from './year-at';
import { type Story } from '../stories';
import { FPS, totalSeconds } from './step-at';
import { cameraAt } from './camera-at';
import { clockAt } from './clock-at';

/** How visible a data slot is at t (fading in and out over FADE). */
export const slotAlpha = (slot: DataSlot | undefined, t: number) => (slot ? window_(t, slot.joinIn ? slot.start - FADE : slot.start, slot.joinOut ? slot.end + FADE : slot.end) : 0);

/** How many frames need the map redrawn (the camera or the clock moved since the previous one); the others reuse it. */
export function mapFrames(s: Story, fps = FPS): number {
  const n = Math.round(totalSeconds(s) * fps);
  let last = '', count = 0;
  for (let f = 0; f < n; f++) {
    const t = f / fps;
    const key = `${cameraAt(s, t).map((v) => v.toFixed(6)).join()}|${clockAt(s, t) ?? ''}`;
    if (key !== last) { count++; last = key; }
  }
  return count;
}
