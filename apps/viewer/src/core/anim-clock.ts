// The clock of the animated effects (traffic streams, twinkling stars, pulsing dots, splat sorting). Live it is the
// browser's clock; during a video export it is the frame's own time, so every frame is a pure function of t and two
// renders of the same story give the same clip (the / Remotion lesson: nothing depends on the wall clock).
let exportTime: number | null = null;

/** Seconds for the animations: the export frame's time while exporting, the browser's clock otherwise. */
export const animSeconds = (): number => (exportTime !== null ? exportTime : performance.now() / 1000);

/** True while a video export drives the frames. */
export const exporting = (): boolean => exportTime !== null;

/** Set by the video export for each frame (seconds from the clip's start); null when it ends. */
export function setExportTime(t: number | null) { exportTime = t; }
