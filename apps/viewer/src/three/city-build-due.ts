// When the city layer builds its walls and edges outside the map's 'idle'. The geometry used to be built at 'idle'
// alone, which MapLibre does not fire while the camera moves or tiles load. With the ink look on, a camera moved by
// the story (not by the visitor's hand) builds it during the move too, at most every MOVING_BUILD_MS; in a video
// export every frame builds for its own camera, once the buildings' tiles are in, so the frame is a function of the
// camera alone and not of the frame before it.

/** The least time between two builds while the story moves the camera, live. */
export const MOVING_BUILD_MS = 300;

export interface BuildDue {
  /** The ink look (fx.ink) is on: the walls and the fat edges are the buildings' look, not a night detail. */
  ink: boolean;
  /** A video export drives the frames. */
  exporting: boolean;
  /** The buildings' source has every tile of this view (the export waits for it before it draws the frame). */
  sourceLoaded: boolean;
  /** The camera moved since the last build, and not by a gesture of the visitor. */
  movedByStory: boolean;
  /** Milliseconds since the last build asked for here. */
  sinceBuildMs: number;
}

/** True when a frame about to be drawn must build the geometry first (the build itself skips an unchanged view). */
export function buildDue(s: BuildDue): boolean {
  if (!s.ink) return false;
  if (s.exporting) return s.sourceLoaded;
  return s.movedByStory && s.sinceBuildMs >= MOVING_BUILD_MS;
}

/** A move event of the map that no gesture caused (a step's flight, the camera rig, an export frame). */
export const movedByStory = (e: { originalEvent?: unknown }): boolean => !e.originalEvent;
