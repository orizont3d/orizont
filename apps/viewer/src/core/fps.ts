
export const FPS_BAR = 50;

/** The frames per second of `frames` drawn in `ms` milliseconds (0 without time). */
export const fpsOf = (frames: number, ms: number) => (ms > 0 ? (frames * 1000) / ms : 0);
