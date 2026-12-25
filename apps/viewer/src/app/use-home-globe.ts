import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { placeIds, places } from '../core/config';
import { HANDOFF, HOME_TRANSITION } from '../core/home-flight';
import { GLOBE_VIEW } from '../core/initial-state';
import { singleKeysOn } from '../core/key-help';
import { globalViewActive } from '../core/global-entry';
import { availableModules, openingModule } from '../core/module';
import { modules as allModules } from '../core/modules';
import { openingCamera } from '../core/opening-camera';
import { themeForPick } from '../core/pick-theme';
import { PUBLIC } from '../core/public-build';
import { placeStories, storyCountText } from '../core/start-stories';
import { stories } from '../core/stories';
import type { AppState, Camera, HandoffCamera, Lang } from '../core/types';
import type { PlayState } from '../ui/PlayStory';
import { useQuakes } from '../ui/use-clocks';
import { useStudyPlace } from '../ui/use-study-place';
import { HOME_FLIGHT_S, inList } from './link-flags';
import { GLOBE_F2, GLOBE_F2_FLAG } from '../core/globe-f2-flag';
import { clearLastZone, saveLastZone } from '../core/last-zone';

interface HomeGlobeArgs {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  update: (patch: Partial<AppState>) => void;
  goTo: (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;
  lang: Lang;
  /** The zoom burst as the camera leaves the globe (the look's `burst`). */
  burst: boolean;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  stopClock: () => void;
}

/** The start globe: its cities, the place picked from it and the flight down, the way back to it, its moment in time
 *  with the earthquakes before it, and the place studied on it. */
export function useHomeGlobe({ state, setState, update, goTo, lang, burst, setPlay, stopClock }: HomeGlobeArgs) {
  // The start screen: pick a place (fly from the globe), start its tour, or come back to the globe. The start screen
  // with only the globe and the ring: the panel, the bar and the weather fold; H toggles it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const toggleBare = useCallback(() => { setState((prev) => ({ ...prev, bare: !prev.bare })); window.setTimeout(() => window.dispatchEvent(new Event('od:relayout')), 0); }, []);
  useEffect(() => {
    if (!state.home) return;
    const onKey = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; if (e.key.toLowerCase() === 'h' && singleKeysOn() && !e.ctrlKey && !e.metaKey && !e.altKey && !t?.closest('input, textarea, select, [contenteditable="true"]')) { e.preventDefault(); toggleBare(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.home, toggleBare]);
  // The start globe's cities (step 2b), the same array between renders so the scene does not rebuild them. The public
  // build's points carry the count from the catalog (core/start-stories.ts). The name alone on the point, the count
  // apart, under the name on hover or focus (city-labels.tsx).
  const homeCities = useMemo(() => placeIds.filter(inList).map((id) => {
    const n = placeStories(stories, id).length;
    return { id, name: places[id].name[lang], lng: places[id].center[0], lat: places[id].center[1], ...(PUBLIC && n > 0 ? { count: storyCountText(n, lang) } : {}) };
  }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placeIds.join(','), lang]);
  // The public start screen: the place whose card is open (a click on a point of the globe or on a place button).
  const [startCard, setStartCard] = useState<string | null>(null);
  useEffect(() => {
    if (!GLOBE_F2_FLAG.enabled || state.home) return;
    const timer = window.setTimeout(() => saveLastZone({ place: state.place, theme: state.theme, cam: state.cam }), 600);
    return () => window.clearTimeout(timer);
  }, [state.home, state.place, state.theme, state.cam]);
  const goHome = () => { if (GLOBE_F2_FLAG.enabled && !GLOBE_F2.keepAfterGlobe) clearLastZone(); setStartCard(null); setPlay(null); stopClock(); update({ home: true, story: undefined, projection: 'globe', theme: 'noapte', modules: [], loc: undefined }); goTo(GLOBE_VIEW, 4); };
  const [handoff, setHandoff] = useState(false);
  const handoffEnd = useRef(0);
  // The zoom burst as the camera leaves the globe for a city.
  const [burstAt, setBurstAt] = useState(0);
  /** `from`: the view the start globe's flight ended on (globe-start/start-view.ts); the map starts there. `extra`: more of
   *  the state set with the place (M4, flag `loc`: a point's place opens with no module and its `loc`). */
  const pickPlace = (id: string, from?: HandoffCamera, extra?: Partial<AppState>) => {
    const p = places[id];
    // The start's stars stay behind the map (transparent there) until it has flown down from the globe.
    if (from) { setHandoff(true); window.clearTimeout(handoffEnd.current); handoffEnd.current = window.setTimeout(() => setHandoff(false), (HANDOFF.readyMaxS + HOME_TRANSITION.fadeS + HOME_TRANSITION.mapS + 0.3) * 1000); }
    if (state.home && burst) setBurstAt(Date.now());
    const offered = availableModules(allModules, p);
    update({ home: false, place: id, theme: themeForPick(!!state.home, id, state.theme, p.defaultTheme), modules: openingModule(offered), story: undefined, projection: undefined, ...extra });
    // From the globe the flight takes its time (Earth, region, city), so the scale change can be followed.
    // After the start globe's own flight, the rest of the way down is shorter.
    goTo({ lng: p.center[0], lat: p.center[1], ...openingCamera(p) }, state.home ? (from ? HOME_TRANSITION.mapS : HOME_FLIGHT_S) : 5, from, from ? HOME_TRANSITION.fadeS : 0);
  };
  // The time machine on the start globe: the moment in the link (UTC), and the earthquakes of the 30 days before it
  // from the USGS catalogue (the past day when live).
  const when = useMemo(() => (state.when ? new Date(`${state.when}:00Z`) : null), [state.when]);
  const quakes = useQuakes(!!state.home, when);
  // GLOBAL-VIEW F3: only with the global view on on the start globe; without it nothing here reads or draws anything.
  const study = useStudyPlace(globalViewActive(state.global, window.location.search) && !!state.home, places);
  return { toggleBare, homeCities, startCard, setStartCard, goHome, handoff, burstAt, pickPlace, when, quakes, study };
}
