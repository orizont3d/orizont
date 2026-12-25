// The video export's progress while it draws the ending. The map's frames (the clip's and the fly-out's) report as
// "frame n of m"; the rest of the ending (the cross-fade and the hold of the end card) is drawn after them, over the
// map's last frame. A long hold is hundreds of frames with the bar already full: without a report of its own the dialog
// looks stopped and a watchdog that waits for progress gives up on an export that is working.

/** How many of the ending's frames between two reports: as often as the map's frames report. */
export const END_REPORT_EVERY = 5;

/** Where the ending stands at its frame `e` (counted from the ending's start, 0-based), for the frames that report:
 *  the first, every END_REPORT_EVERY-th and the last; null for the others. `flyN`: the ending's frames drawn with the
 *  map (already counted with the clip's), `n`: all the ending's frames. `frame` is 1-based, as the dialog says it. */
export function endProgress(e: number, flyN: number, n: number): { frame: number; total: number } | null {
  const total = n - flyN, frame = e - flyN + 1;
  if (!(total > 0) || frame < 1 || frame > total) return null;
  return frame === 1 || frame === total || frame % END_REPORT_EVERY === 0 ? { frame, total } : null;
}
