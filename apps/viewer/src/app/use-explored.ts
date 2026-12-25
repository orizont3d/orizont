// Once the reader has moved the map by hand on a story step, the step's card offers "Back to this step's view". Only a
// move made by the reader counts (MapLibre gives such a move its DOM event, `originalEvent`); the story's own flights
// have none. A new step (`key`) starts again from the step's own view. Camera only: nothing here touches a source, a
// layer or the theme.
import { useEffect, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';

/** Whether a camera move carries the reader's own input (a drag, the wheel, a pinch, the keyboard on the canvas). */
export const byReader = (e: { originalEvent?: unknown } | undefined): boolean => !!e?.originalEvent;

/** Whether the reader moved the map by hand since `key` last changed (false while `on` is false), and the reset the
 *  "Back" button calls once it has sent the camera home. */
export function useExplored(map: MLMap | null, key: string, on: boolean): [boolean, () => void] {
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!map || !on) return;
    const onMove = (e: { originalEvent?: unknown }) => { if (byReader(e)) setMoved(true); };
    map.on('movestart', onMove);
    // another step, another map or the reader's tour ended: the step's own view again, so no "Back" until the next move
    return () => { map.off('movestart', onMove); setMoved(false); };
  }, [map, key, on]);
  return [on && moved, () => setMoved(false)];
}
