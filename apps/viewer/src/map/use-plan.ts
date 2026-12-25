import { useEffect, useRef } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { DEFAULT_FOV, fovAt, PLAN_FOV } from '../core/plan';
import { animSeconds } from '../core/anim-clock';

export function usePlan(map: MLMap | null, on: boolean, reducedMotion: boolean, seconds = 1.4) {
  const before = useRef<{ pitch: number; maxPitch: number } | null>(null);
  useEffect(() => {
    if (!map) return;
    if (!on && !before.current) return;
    const from = { pitch: map.getPitch(), bearing: map.getBearing(), fov: map.getVerticalFieldOfView() };
    if (on) {
      before.current = { pitch: from.pitch, maxPitch: map.getMaxPitch() };
    } else {
      map.setMaxPitch(before.current!.maxPitch);
    }
    const to = on ? { pitch: 0, bearing: 0, fov: PLAN_FOV } : { pitch: before.current!.pitch, bearing: from.bearing, fov: DEFAULT_FOV };
    // The shortest way round to north.
    const turn = ((((to.bearing - from.bearing) % 360) + 540) % 360) - 180;
    const finish = () => {
      if (on) map.setMaxPitch(0);
      else before.current = null;
    };
    const step = (t: number) => {
      const e = t * t * (3 - 2 * t);
      map.setVerticalFieldOfView(fovAt(t, from.fov, to.fov));
      map.jumpTo({ pitch: from.pitch + (to.pitch - from.pitch) * e, bearing: from.bearing + turn * e });
    };
    if (reducedMotion) { step(1); finish(); return; }
    let raf = 0;
    // The shared clock (core/anim-clock): an export records the move frame by frame.
    const t0 = animSeconds();
    const tick = () => {
      const t = Math.min(1, (animSeconds() - t0) / seconds);
      step(t);
      if (t < 1) raf = requestAnimationFrame(tick); else finish();
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); };
  }, [map, on, reducedMotion, seconds]);
}
