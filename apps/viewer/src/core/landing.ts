// When a step's camera has stopped moving, read from the clip's own camera (pure; the clip's frame and the
// short lines both use it: the year animation and the lines that wait for the landing start from the same second).
import type { Story } from './stories';
import { cameraAt } from './video-timeline/camera-at';

const landings = new WeakMap<object, Map<string, number>>();
/** Seconds into a step (starting at `start`, `duration` long) at which the clip's camera has stopped moving: the last
 *  frame (30 a second) on which it still differs from where it stands at the step's end. 0 for a step without a move. */
export function landedAt(clip: { steps: { duration: number }[] }, start: number, duration: number): number {
  let m = landings.get(clip);
  if (!m) { m = new Map(); landings.set(clip, m); }
  const key = `${start}|${duration}`;
  let at = m.get(key);
  if (at === undefined) {
    const end = cameraAt(clip as unknown as Story, start + duration - 0.002), moved = (c: readonly number[]) => Math.abs(c[2] - end[2]) > 0.004 || Math.abs(c[0] - end[0]) > 0.002 || Math.abs(c[1] - end[1]) > 0.002 || Math.abs(c[3] - end[3]) > 0.05 || Math.abs(c[4] - end[4]) > 0.05;
    at = 0;
    for (let k = Math.floor(duration * 30) - 1; k >= 0; k--) if (moved(cameraAt(clip as unknown as Story, start + k / 30))) { at = (k + 1) / 30; break; }
    m.set(key, at);
  }
  return at;
}
