// Play drives the camera with jumpTo and no padding, so a padding the app's map still carried (the start globe's
// panel, the hand-over from the start globe) moved the clip's centre off the frame's. The export's map has none.
// While Play runs the map's padding is none; the app's own comes back when Play closes.
import type { Map as MLMap } from 'maplibre-gl';

type Padded = Pick<MLMap, 'getPadding' | 'setPadding'>;
const NONE = { top: 0, bottom: 0, left: 0, right: 0 };

/** Sets the map's padding to none and returns what puts the padding it had back (nothing to do when it had none). */
export function unpadForPlay(m: Padded): () => void {
  const was = m.getPadding();
  if (!was || (!was.top && !was.bottom && !was.left && !was.right)) return () => {};
  m.setPadding(NONE);
  return () => m.setPadding(was);
}
