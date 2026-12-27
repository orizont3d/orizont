import { PRELAUNCH_TUNE_BUTTON } from '../core/prelaunch';
import { hasPrivate } from '../core/private-slots';
import { type Story } from '../core/stories';
import { liteTools } from '../core/lite-fx';
import type { ToolProps } from '../ui/ToolColumn';
import { TOOLS_ON } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';
import { placeTime } from '../core/time';
import type { AppState, Camera, HandoffCamera } from '../core/types';
import { dayAt } from '../core/night-time';
import type { Dispatch, SetStateAction } from 'react';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';
import type { useBuildingPick } from './use-building-pick';
import type { useSkyViews } from './use-sky-views';
import type { useDiorama } from './use-diorama';
import type { useToolPanels } from './use-tool-panels';
import type { useTravel } from './use-travel';
type Update = (patch: Partial<AppState>) => void;
type GoTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;

interface ToolPropsArgs {
  state: AppState;
  update: Update;
  goTo: GoTo;
  place: Place;
  lang: Lang;
  looks: FxValues;
  /** The light 2D mode: the tools that need the 3D map are not offered. */
  lite: boolean;
  story: Story | null | undefined;
  tools: ReturnType<typeof useToolPanels>;
  travel: ReturnType<typeof useTravel>;
  layersOpen: boolean;
  setLayersOpen: Dispatch<SetStateAction<boolean>>;
  fullscreen: boolean;
  toggleFullscreen: () => void;
  setHelpOpen: (open: boolean) => void;
  openSky: ReturnType<typeof useSkyViews>['openSky'];
  dioramaSource: ReturnType<typeof useDiorama>['dioramaSource'];
  setDiorama: ReturnType<typeof useDiorama>['setDiorama'];
  buildingsKey: string | null;
  setChosen: ReturnType<typeof useBuildingPick>['setChosen'];
  chooseFrom: ReturnType<typeof useBuildingPick>['chooseFrom'];
  openReport: () => Promise<void>;
  tuneOn: boolean;
  setTuneOn: Dispatch<SetStateAction<boolean>>;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  setExportOpen: (open: boolean) => void;
}

/** What each tool button does here. A tool the place has no data for, or the build does not carry, gets no handler,
 *  and the tool column leaves its button out. */
export function buildToolProps({ state, update, goTo, place, lang, looks, lite, story, tools, travel, layersOpen, setLayersOpen, fullscreen, toggleFullscreen, setHelpOpen, openSky, dioramaSource, setDiorama, buildingsKey, setChosen, chooseFrom, openReport, tuneOn, setTuneOn, setPlay, setExportOpen }: ToolPropsArgs): ToolProps {
  const { setJoyOpen, setProfileOpen, setCatalogOpen, userDataOn, setUserDataOpen, setHengeOpen, setSpheresOpen, setQuizOpen, setModelOpen, setThenOpen, setPathOpen, setIsovistOpen, setPlaceCardOpen, setAskOpen, setSplatOpen } = tools;
  const { driving, setDriving, setRiding, followFlight } = travel;
  const nudgeCamera = (patch: Partial<Camera>, seconds = 0.5) => {
    const base = state.cam ?? { lng: place.center[0], lat: place.center[1], ...place.camera };
    goTo({ ...base, ...patch }, seconds);
  };
  const toolProps: ToolProps = {
    onKeys: () => setHelpOpen(true),
    cam: state.cam,
    lang: lang,
    layersOpen: layersOpen,
    fullscreen: fullscreen,
    photo: !!state.photo,
    onCamera: nudgeCamera,
    onLayers: () => setLayersOpen((v) => !v),
    onData: () => update({ view: 'list' }),
    onFullscreen: toggleFullscreen,
    onPhoto: () => update({ photo: !state.photo }),
    onSky: !TOOLS_ON ? undefined : () => { const c = state.cam ?? { lng: place.center[0], lat: place.center[1] }; openSky(c.lng, c.lat); },
    onDiorama: !TOOLS_ON ? undefined : place.sources.ortho && place.sources.terrain ? () => { const d = dayAt(place.center[0], place.center[1], state.t ? placeTime(state.t, place.timezone) : new Date()); setDiorama(d); }
            : (state.cam?.zoom ?? 0) >= looks.diorama.minZoom && place.sources.buildings ? () => {
              const v = dioramaSource.current?.(looks.diorama.maxKm);
              if (!v) return;
              const c = state.cam ?? { lng: place.center[0], lat: place.center[1] };
              setDiorama({ ...dayAt(c.lng, c.lat, state.t ? placeTime(state.t, place.timezone) : new Date()), view: v });
            } : undefined,
    onJoy: TOOLS_ON && place.sources.terrain ? () => setJoyOpen(true) : undefined,
    onProfile: place.sources.terrain ? () => setProfileOpen((v) => !v) : undefined,
    onCatalog: TOOLS_ON ? () => setCatalogOpen(true) : undefined,
    onUserData: userDataOn ? () => setUserDataOpen(true) : undefined,
    onHenge: place.sources['street-axes'] && !driving ? () => setHengeOpen((v) => !v) : undefined,
    onChase: state.modules.includes('zboruri') && place.sources.flights && !driving ? () => void followFlight() : undefined,
    onSpheres: TOOLS_ON && place.spheres?.length && !driving ? () => setSpheresOpen((v) => !v) : undefined,
    onWalk: TOOLS_ON && place.walk && place.sources.walk && !driving ? () => update({ walk: state.walk ? undefined : true }) : undefined,
    onQuiz: TOOLS_ON && buildingsKey && !driving ? () => { setChosen(null); setQuizOpen((v) => !v); } : undefined,
    onBuilding: buildingsKey && !driving ? () => chooseFrom() : undefined,
    onModel: !TOOLS_ON || driving ? undefined : () => setModelOpen((v) => !v),
    onThen: place.photos?.length && !driving ? () => setThenOpen((v) => !v) : undefined,
    onPath: !TOOLS_ON || driving ? undefined : () => setPathOpen((v) => !v),
    onIsovist: TOOLS_ON && place.sources.buildings ? () => setIsovistOpen((v) => !v) : undefined,
    onPlaceCard: () => setPlaceCardOpen((v) => !v),
    onAsk: () => setAskOpen((v) => !v),
    onPlan: driving ? undefined : () => update({ plan: state.plan ? undefined : true }),
    plan: !!state.plan,
    onRide: TOOLS_ON && place.sources.ride ? () => setRiding(true) : undefined,
    onReport: TOOLS_ON ? () => void openReport() : undefined,
    onTune: PRELAUNCH_TUNE_BUTTON && hasPrivate('TunePanel') ? () => setTuneOn((v) => !v) : undefined,
    tuneOpen: tuneOn,
    onDrive: TOOLS_ON ? () => { setRiding(false); setPlay(null); setDriving((v) => !v); } : undefined,
    onSplat: TOOLS_ON ? () => setSplatOpen(true) : undefined,
    onExport: story ? () => { setPlay(null); setExportOpen(true); } : undefined,
  };
  // On the flat map the tools that need the 3D are not offered (core/lite-fx.ts LITE_TOOLS_OFF).
  if (lite) Object.assign(toolProps, liteTools(toolProps));
  return toolProps;
}
