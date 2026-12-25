import { useEffect, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { addStdControls, type StdControls } from '../map/std-controls';
import type { FxSource } from '../core/fx-sources';
import { holdMap } from '../map/hold-map';
import { gradeFilter } from '../core/grade';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';


// Small effects that put one thing of the app's state on the map. Each hook is one effect.

/** The map held still while a slide is shown, until unlocked; released only if this held it. */
export function useSlideHold(mapInst: MLMap | null, presenting: boolean, mapLocked: boolean) {
  // The map held still while a slide is shown, until unlocked; released only if this held it (other modes keep theirs).
  const held = useRef(false);
  useEffect(() => {
    if (!mapInst) return;
    const hold = presenting && mapLocked;
    if (hold !== held.current) { holdMap(mapInst, hold); held.current = hold; }
  }, [mapInst, presenting, mapLocked]);
}

/** The Three.js layers' debug view follows the look (lazy: Three loads only when needed). */
export function useDebugView(mapInst: MLMap | null, looks: FxValues) {
  // How it's made: the Three.js layers' debug view follows the look (lazy: Three loads only when needed).
  const debugView = looks.debug.view;
  useEffect(() => {
    if (debugView === 'off' && !mapInst) return;
    void import('../three/layer-camera').then((m) => { m.setDebugView(debugView); mapInst?.triggerRepaint(); });
  }, [debugView, mapInst]);
}

/** MapLibre's own controls (map/std-controls.ts), renamed when the language changes; the fullscreen one on wide
 *  screens only. */
export function useStdControls(mapInst: MLMap | null, stdOn: boolean, lang: Lang, narrowNow: boolean) {
  // MapLibre's own controls in the simple interface (map/std-controls.ts): on the city map only (not on the start globe,
  // a film or a photo), renamed when the language changes; the fullscreen one on wide screens only.
  const std = useRef<StdControls | null>(null);
  useEffect(() => {
    if (!stdOn || !mapInst) return;
    const c = addStdControls(mapInst, lang, !narrowNow);
    std.current = c;
    return () => { c.remove(); std.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stdOn, mapInst, narrowNow]);
  useEffect(() => { std.current?.relabel(lang); }, [lang]);
}

/** The look's colour grade on the map too (a CSS filter on the map canvas), when asked. */
export function useLiveGrade(mapInst: MLMap | null, looks: FxValues) {
  // The look's colour grade on the map too (a CSS filter on the map canvas), when asked.
  const liveGrade = looks.grade.live ? gradeFilter(looks.grade) : '';
  useEffect(() => {
    const canvas = mapInst?.getCanvas();
    if (canvas) canvas.style.filter = liveGrade;
  }, [mapInst, liveGrade]);
}

/** The effects' own sources (credits of the cartouche and the export), loaded on demand. */
export function useFxSources(looks: FxValues, place: Place) {
  // The effects' own sources (credits of the cartouche and the export), loaded on demand: out of the entry.
  const [fxSrc, setFxSrc] = useState<FxSource[]>([]);
  useEffect(() => { let alive = true; void import('../core/fx-sources').then((x) => { if (alive) setFxSrc(x.fxSources(looks, place)); }); return () => { alive = false; }; }, [looks, place]);
  return fxSrc;
}
