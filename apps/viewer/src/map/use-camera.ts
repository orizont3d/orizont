// The camera's requests on the map (MapView): a flight to a place or a story step, the scroll's glide, and the slow
// drift while a story plays; instant when the visitor prefers reduced motion.
import { useEffect, useRef, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Camera, HandoffCamera, Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import type { CameraRig } from './rig';
import { EASE } from '../core/ease';
import { HANDOFF } from '../core/home-flight';
import { fitTarget } from '../core/lite-camera';
import { liteOn } from '../core/lite-mode';
import { openingCamera } from '../core/opening-camera';

const DRIFT_DEG_PER_S = 0.5;

function whenDrawn(m: MLMap, done: () => void) {
  let over = false, frames = 0;
  const finish = () => { if (over) return; over = true; window.clearTimeout(cap); m.off('idle', onIdle); m.off('render', count); done(); };
  const count = () => { frames++; };
  const onIdle = () => { if (frames >= 2 && m.isStyleLoaded() && m.areTilesLoaded()) finish(); else m.triggerRepaint(); };
  const cap = window.setTimeout(finish, HANDOFF.readyMaxS * 1000);
  m.on('render', count);
  m.on('idle', onIdle);
  m.triggerRepaint();
}

export function useCamera(map: Ref<MLMap | null>, rig: Ref<CameraRig | null>, latest: Ref<{ drift?: boolean; reducedMotion: boolean }>, go: { id: number; cam?: Camera; duration?: number; from?: HandoffCamera; delay?: number }, follow: Camera | undefined, drift: boolean | undefined, reducedMotion: boolean, place: Place, theme: Theme) {
  // The landing handler of the flight in progress: a newer request takes it off before it stops that flight, or the stop's
  // own `moveend` would start the drift in the middle of setting up the next flight (MapLibre then runs a frame of the
  // flight it has just stopped: "this._onEaseFrame is not a function", on a step key while the tour plays).
  const landing = useRef<(() => void) | null>(null);
  // Camera requests (place switch, story step); instant when the user prefers reduced motion.
  useEffect(() => {
    const m = map.current;
    if (!m || go.id === 0) return;
    if (landing.current) { m.off('moveend', landing.current); landing.current = null; }
    rig.current?.stop();
    // From the start globe's flight: the map starts on the view the globe ended on, its centre where the start globe's
    // stands (the padding), and flies the padding back to none.
    if (go.from) m.jumpTo({ center: [go.from.lng, go.from.lat], zoom: go.from.zoom, bearing: go.from.bearing, pitch: go.from.pitch, ...(go.from.padding ? { padding: go.from.padding } : {}) });
    const target = go.cam
      ? { center: [go.cam.lng, go.cam.lat] as [number, number], zoom: go.cam.zoom, bearing: go.cam.bearing, pitch: go.cam.pitch }
      : { center: place.center as [number, number], ...openingCamera(place) };
    const unpad = go.from?.padding ? { padding: { left: 0, right: 0, top: 0, bottom: 0 } } : {};
    // On the flat map the step's camera is its flat view (north up, the zoom stepped back by its tilt). A view past
    // the horizon (the sky from the ground) needs the higher pitch limit first (core/lite-camera.ts fitTarget).
    const fit = fitTarget(target, liteOn(), m.getMaxPitch());
    Object.assign(target, fit.target);
    if (fit.raise !== null) m.setMaxPitch(fit.raise);
    if (reducedMotion) m.jumpTo({ ...target, ...unpad });
    else {
      // Over 3D terrain (N6) the centre's elevation glides from here to the target's instead of following every hill
      // under the centre on the way (a clamped centre makes the camera bob); clamped again when the flight lands.
      // Read when the flight starts (after the start globe's wait the city's terrain is on): read before it,
      // the landing clamped to the ground after the stop and the map shifted.
      let elevation: number | null = null;
      // Once the flight lands, the rig takes over with a slow turn while the story step plays.
      const landed = () => {
        landing.current = null;
        if (elevation !== null) m.setCenterClampedToGround(true);
        if (latest.current.drift && !latest.current.reducedMotion) rig.current?.drift(DRIFT_DEG_PER_S);
      };
      // After the start globe's cross-fade (go.delay), the map's own flight begins; its landing is listened for from
      // then (a move while it waits is not the landing).
      const fly = () => {
        if (landing.current) m.off('moveend', landing.current);
        elevation = m.getTerrain() && fxOf(theme).cameraGround.enabled ? m.queryTerrainElevation(target.center) : null;
        if (elevation !== null) m.setCenterClampedToGround(false);
        landing.current = landed;
        m.once('moveend', landed);
        m.flyTo({ ...target, ...unpad, ...(elevation !== null ? { elevation } : {}), duration: (go.duration ?? 2.5) * 1000, easing: EASE.camera, essential: false });
      };
      // The start globe's last frame stays until the map has drawn this view (style and tiles in, at most
      // HANDOFF.readyMaxS), then cross-fades over go.delay; the flight starts once it is gone.
      if (go.from) whenDrawn(m, () => { window.dispatchEvent(new Event('od:handoff-ready')); window.setTimeout(fly, (go.delay ?? 0) * 1000); });
      else if (go.delay) window.setTimeout(fly, go.delay * 1000); else fly();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go.id]);

  // Scroll mode: glide to the target the scroll asks for.
  useEffect(() => {
    const m = map.current;
    if (!m || !follow) return;
    if (reducedMotion) m.jumpTo({ center: [follow.lng, follow.lat], zoom: follow.zoom, bearing: follow.bearing, pitch: follow.pitch });
    else rig.current?.follow(follow, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, reducedMotion]);

  // Pause / stop: the drift stops with the story.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!drift || reducedMotion) rig.current?.stop();
    else if (!m.isMoving()) rig.current?.drift(DRIFT_DEG_PER_S);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drift, reducedMotion]);
}
