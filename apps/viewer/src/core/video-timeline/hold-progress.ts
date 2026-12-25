import { type Story } from '../stories';
import { spanAt } from './pace-story';

/** How far the step's own move has gone `u` seconds into it: 0 until the camera has landed and held still, then eased
 *  (GLIDE) to 1 before its end hold (E2). */
export function holdProgress(s: Story, i: number, u: number): number {
  const w = spanAt(s, i);
  if (w.to - w.from <= 0.001) return u >= w.to ? 1 : 0;
  return w.ease(Math.min(1, Math.max(0, (u - w.from) / (w.to - w.from))));
}
