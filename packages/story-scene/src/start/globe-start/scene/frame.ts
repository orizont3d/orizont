// What every part of the start globe's scene reads in a frame: the per-frame step of each part, called by the loop that
// owns the renderer (engine.ts for the start, still.ts for the ending).
import type { PerspectiveCamera } from "three";

export interface FrameState {
  camera: PerspectiveCamera;
  /** The canvas's size in CSS pixels. */
  size: { width: number; height: number };
  /** Seconds since the loop started, and since the last frame. */
  elapsed: number;
  delta: number;
}

/** A part of the scene with something to do each frame, and its GPU objects to free. */
export interface ScenePart {
  frame?: (f: FrameState) => void;
  dispose: () => void;
}
