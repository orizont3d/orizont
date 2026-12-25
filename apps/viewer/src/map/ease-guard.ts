// A guard on MapLibre's camera frame callback. In MapLibre 6 the camera's ease runs from a render-frame callback
// (`_renderFrameCallback`); when an ease is stopped and another started inside that same callback (a move handler
// easing the map), the old callback re-queues itself and later runs with `_onEaseFrame` already deleted, throwing
// "this._onEaseFrame is not a function". The guarded callback skips a frame whose ease is gone. Private fields: if a
// MapLibre update renames them the guard does nothing (the error would come back, nothing else breaks).
import type { Map as MLMap } from 'maplibre-gl';

type EaseCamera = { _renderFrameCallback?: () => void; _onEaseFrame?: unknown; __eased?: true };

export function guardEaseFrames(m: MLMap) {
  for (const cam of [(m as unknown as { _camera?: EaseCamera })._camera, m as unknown as EaseCamera]) {
    if (!cam || cam.__eased || typeof cam._renderFrameCallback !== 'function') continue;
    const run = cam._renderFrameCallback;
    cam._renderFrameCallback = () => { if (typeof cam._onEaseFrame === 'function') run(); };
    cam.__eased = true;
  }
}
