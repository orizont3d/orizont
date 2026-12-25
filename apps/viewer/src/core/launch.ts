
export const LAUNCH_AT: number = Number.POSITIVE_INFINITY;

/** Whether a launch moment is set at all. */
export const LAUNCH_SET = Number.isFinite(LAUNCH_AT);

/** Whether the app is open to everyone at this moment (milliseconds since 1970, the reader's clock). */
export const isLaunched = (now: number = Date.now()): boolean => LAUNCH_SET && now >= LAUNCH_AT;
