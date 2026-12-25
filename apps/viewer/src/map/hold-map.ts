// Holds the map still (presentation mode, element 4): no drag, wheel, pinch, keys or double click while held, so a
// slide never traps the page's scroll; everything back when released.
import type { Map as MLMap } from 'maplibre-gl';

export function holdMap(m: MLMap, held: boolean) {
  for (const h of [m.scrollZoom, m.dragPan, m.dragRotate, m.keyboard, m.doubleClickZoom, m.touchZoomRotate, m.touchPitch, m.boxZoom]) {
    if (held) h.disable(); else h.enable();
  }
}
