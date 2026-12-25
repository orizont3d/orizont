import { useEffect, useRef } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { type Story } from '../core/stories';
import { type GroundSky } from '../ui/GroundSkyBar';
import { placeTime } from '../core/time';
import type { AppState, Camera, HandoffCamera, Theme } from '../core/types';
import type { FxValues } from '../core/fx';
import type { Place } from '../core/types';


interface StepToolsArgs {
  /** The step on screen and its story. */
  stepOwn: Story['steps'][number] | undefined;
  story: Story | null | undefined;
  mapInst: MLMap | null;
  place: Place;
  theme: Theme;
  looks: FxValues;
  reducedMotion: boolean;
  update: (patch: Partial<AppState>) => void;
  goTo: (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;
  setProfileLine: (line: [number, number][] | undefined) => void;
  setProfileOpen: (open: boolean) => void;
  setGroundSky: (sky: GroundSky | null) => void;
}

/** What a story step opens by itself, and closes when the step is left: the profile tool with its line, the landing
 *  approach on the map, the real sky over its point, the place's walking tour. */
export function useStepTools({ stepOwn, story, mapInst, place, theme, looks, reducedMotion, update, goTo, setProfileLine, setProfileOpen, setGroundSky }: StepToolsArgs) {
  const stepProfile = stepOwn?.profile;
  const profileByStep = useRef(false);
  useEffect(() => {
    if (stepProfile) { profileByStep.current = true; setProfileLine(stepProfile); setProfileOpen(true); return; }
    if (profileByStep.current) { profileByStep.current = false; setProfileLine(undefined); setProfileOpen(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the two setters are state setters, stable
  }, [stepProfile]);
  // A step that shows the landing approach (the drive's own ribbon, from the place's runway).
  const stepApproach = stepOwn?.approach?.progress;
  useEffect(() => {
    const m = mapInst, rw = place.airfield?.runway;
    if (!m) return;
    void Promise.all([import('../map/route-ribbon'), import('../core/route')]).then(([rr, rt]) => {
      if (stepApproach === undefined || !rw) { rr.clearRoute(m, 'story'); return; }
      rr.setRoute(m, 'story', rt.approachRoute(rw[0] as [number, number], rw[1] as [number, number], 8000), stepApproach, looks.route, theme);
    });
  }, [mapInst, stepApproach, place, theme, looks.route]);
  // A step that opens the real sky over its point, at the step's hour; leaving the step closes what it opened.
  const stepSky = stepOwn?.sky ? stepOwn : undefined;
  const skyByStep = useRef(false);
  useEffect(() => {
    if (stepSky && story) {
      skyByStep.current = true;
      const t = stepSky.t ?? story.t;
      setGroundSky({ lng: stepSky.cam[0], lat: stepSky.cam[1], when: t ? placeTime(t, place.timezone) : new Date(), glow: null, figures: true, spin: false });
      // The step's look up past the horizon: only once the sky has lifted the map's tilt limit (85 degrees otherwise).
      const [lng, lat, zoom, bearing, pitch] = stepSky.cam;
      const lift = window.setTimeout(() => goTo({ lng, lat, zoom, bearing, pitch }, reducedMotion ? 0 : 2), 60);
      return () => window.clearTimeout(lift);
    }
    if (skyByStep.current) { skyByStep.current = false; setGroundSky(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepSky, story]);
  // A step that opens the place's walking tour; leaving the step closes what it opened.
  const stepWalk = !!stepOwn?.walk;
  const walkByStep = useRef(false);
  useEffect(() => {
    if (stepWalk) { walkByStep.current = true; update({ walk: true }); return; }
    if (walkByStep.current) { walkByStep.current = false; update({ walk: undefined }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepWalk]);
}
