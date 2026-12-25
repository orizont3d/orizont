// Automatic quality: the frame rate measured while the map really draws (not while it rests), and the look stepped
// down when it stays low, back up when it stays high. Level 1 lowers the pixel ratio to 1.5, level 2 to 1 and leaves
// out the bloom, level 3 also the particles (rain, snow), the clouds and the height fog. An export always draws at
// level 0 (map/quality.ts). Hysteresis: down after 2 s low, up only after 8 s high.

export interface QualityLook { auto: boolean; /** Down below this many frames a second. */ low: number; /** Up above this. */ high: number; maxLevel: number }
export const QUALITY: QualityLook = { auto: false, low: 40, high: 56, maxLevel: 3 };

/** Gaps longer than this end a run of drawing (the map rested in between). */
const GAP_S = 0.25;
const WINDOW_S = 2;
const MIN_FRAMES = 20;

export class Governor {
  level = 0;
  fps: number | null = null;
  private frames: number[] = [];
  private changed = -Infinity;
  private look: QualityLook;

  constructor(look: QualityLook) { this.look = look; }

  setLook(look: QualityLook) { this.look = look; if (this.level > look.maxLevel) this.level = look.maxLevel; }

  /** A frame drawn at `t` seconds; returns the new level when it changes, else null. */
  frame(t: number): number | null {
    const last = this.frames[this.frames.length - 1];
    if (last !== undefined && t - last > GAP_S) this.frames = [];
    this.frames.push(t);
    while (this.frames.length && t - this.frames[0] > WINDOW_S) this.frames.shift();
    if (this.frames.length < MIN_FRAMES) return null;
    const span = t - this.frames[0];
    if (span < WINDOW_S * 0.75) return null;
    this.fps = (this.frames.length - 1) / span;
    if (this.fps < this.look.low && this.level < this.look.maxLevel && t - this.changed > 2) return this.step(t, 1);
    if (this.fps > this.look.high && this.level > 0 && t - this.changed > 8) return this.step(t, -1);
    return null;
  }

  private step(t: number, by: number): number {
    this.level += by;
    this.changed = t;
    this.frames = [];
    return this.level;
  }
}

/** The map's pixel ratio at a level, from the device's. */
export const pixelRatioAt = (level: number, device: number) => (level >= 2 ? 1 : level >= 1 ? Math.min(device, 1.5) : device);
