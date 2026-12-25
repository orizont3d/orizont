import { type Story } from '../stories';

export const FPS = 30;

/** The clip's video bitrate in bits a second (at ~3.8 Mbit/s the thousands of 1-2 px dots in motion
 *  turned into blocks): 16 Mbit/s up to 1920 x 1080 (any format with as many pixels or fewer), 30 Mbit/s above (the
 *  2560 x 1440 and 1440 x 2560 clips). */
export const clipBitrate = (w: number, h: number) => (w * h > 1920 * 1080 ? 30e6 : 16e6);

export type Cam = [number, number, number, number, number];

export const totalSeconds = (s: Story) => s.steps.reduce((a, st) => a + st.duration, 0);


/** Where step i starts, and the step at time t. */
export function stepAt(s: Story, t: number) {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const d = s.steps[i].duration;
    if (t < start + d || i === s.steps.length - 1) return { i, start, d };
    start += d;
  }
  return { i: 0, start: 0, d: s.steps[0]?.duration ?? 0 };
}
