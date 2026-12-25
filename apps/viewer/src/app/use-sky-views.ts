import { useCallback, useState } from 'react';
import { availableModules } from '../core/module';
import { modules as allModules } from '../core/modules';
import { type GroundSky } from '../ui/GroundSkyBar';
import { TOOLS_ON } from '../ui/incubator-tools';
import { placeTime, wallClock } from '../core/time';
import type { AppState, Camera, HandoffCamera } from '../core/types';
import { nightAt } from '../core/night-time';
import { readGlow } from '../core/night-glow';
import type { Place } from '../core/types';


/** The views of the sky: the Sun, the Moon and the planets from the start globe (`space`), the sky dome over a point
 *  (`skyAtCentre`), the look up from the ground at night (`groundSky`), and the cell a click picked for them. */
export function useSkyViews({ state, update, goTo, place, reducedMotion }: { state: AppState; update: (patch: Partial<AppState>) => void; goTo: (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void; place: Place; reducedMotion: boolean }) {
  const [space, setSpace] = useState<{ focus: 'sun' | 'moon' | 'system'; at: Date } | null>(null);
  const closeSpace = useCallback(() => setSpace(null), []);
  // The sky from the map's centre at the clock's moment (the app's local time of the place).
  const [skyAtCentre, setSkyAtCentre] = useState<{ lng: number; lat: number; when: Date; figures?: boolean; shifted?: boolean } | null>(null);
  // The sky opens at night: the clock's moment if it is night there, else the first night moment after it.
  const openSky = (lng: number, lat: number, figures = false) => {
    const n = nightAt(lng, lat, state.t ? placeTime(state.t, place.timezone) : new Date());
    if (TOOLS_ON) setSkyAtCentre({ lng, lat, when: n.when, shifted: n.shifted, figures });
  };
  // A cell of quiet and stars: go down to that spot, at night, on the real relief, and look up past the horizon at the
  // real sky (stars as many as the spot allows, the Moon, the planets, the constellation figures).
  const [groundSky, setGroundSky] = useState<GroundSky | null>(null);
  const onSkySpot = async (lng: number, lat: number) => {
    const n = nightAt(lng, lat, state.t ? placeTime(state.t, place.timezone) : new Date());
    const w = wallClock(n.when, place.timezone);
    const local = `${w.date}T${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}`;
    const withRelief = state.modules.includes('relief') || !availableModules(allModules, place).some((mod) => mod.id === 'relief') ? state.modules : [...state.modules, 'relief'];
    const glow = await readGlow(lng, lat);
    update({ t: local, theme: 'noapte', modules: withRelief });
    setGroundSky({ lng, lat, when: n.when, glow, figures: true, spin: true });
    goTo({ lng, lat, zoom: 13.2, bearing: state.cam?.bearing ?? 0, pitch: 98 }, reducedMotion ? 0 : 2.5);
  };
  const leaveGroundSky = () => { setGroundSky(null); goTo({ ...(state.cam ?? { lng: place.center[0], lat: place.center[1], ...place.camera }), pitch: 55 }, reducedMotion ? 0 : 1.2); };

  // The cell a click picked (its centre when the list has it), for the inspector's sky button.
  const [cellPick, setCellPick] = useState<{ id: string; lng: number; lat: number; place: string } | null>(null);
  const closeSky = useCallback(() => setSkyAtCentre(null), []);
  return { space, setSpace, closeSpace, skyAtCentre, setSkyAtCentre, openSky, closeSky, groundSky, setGroundSky, onSkySpot, leaveGroundSky, cellPick, setCellPick };
}
