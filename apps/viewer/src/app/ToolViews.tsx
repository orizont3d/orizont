import { Suspense } from 'react';
import { DEMO } from '../core/demo';
import { resolveTheme } from '../core/config';
import { skyFor, sunAt } from '../map/atmosphere';
import { type OdModule, type Row } from '../core/module';
import { modules as allModules } from '../core/modules';
import { useSubunits } from '../core/subunits';
import { useGlobalView } from '../ui/use-global-layers';
import { useStudyPlace } from '../ui/use-study-place';
import { StudyPlaceCard } from '../ui/StudyPlaceCard';
import { GlobeLayersPanel } from '../ui/GlobeLayersPanel';
import { GroundSkyBar } from '../ui/GroundSkyBar';
import { TOOLS_ON, UserDataHost, AreaStatsTool, CatalogDialog, DioramaDialog, IsovistTool, JoyPlotDialog, ModelExport, PathEditor, PeakLight, QuizPanel, RidePanel, SkyDialog, SpaceView, SpherePanel, SplitCompare, WalkPanel } from '../ui/incubator-tools';
import { VisionFilter } from '../ui/VisionFilter';
import { DuotoneFilter } from '../ui/DuotoneFilter';
import { current } from '../core/sun';
import { dataUrl } from '@orizont3d/data/data';
import { SCAN_INSIDE } from '../core/scan';
import { text } from '../i18n';
import type { Dispatch, SetStateAction } from 'react';
import type { ChosenBuilding } from './use-building-pick';
import type { useLayerInspection } from './use-layer-inspection';
import type { useSkyViews } from './use-sky-views';
import type { useDiorama } from './use-diorama';
import type { useToolPanels } from './use-tool-panels';
import type { useTravel } from './use-travel';
import { AskPanel, FlightCard, HengePanel, IntroCard, PhotoThen, PlaceCard, ProfileTool, ScannerView, SeriesFrame } from './lazy-views';
import type { AppView } from './view';
import { placeDataSources } from '../core/licence/outputs';
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';

// The chosen building's card with its actions under the name.
const BuildingSelection = lazy(() => import('../ui/BuildingSelection').then((m) => ({ default: m.BuildingSelection })));

interface ToolViewsProps {
  view: AppView;
  tools: ReturnType<typeof useToolPanels>;
  travel: ReturnType<typeof useTravel>;
  sky: ReturnType<typeof useSkyViews>;
  dio: ReturnType<typeof useDiorama>;
  /** The layer with epochs shown on the second map of the split view. */
  splitMod: OdModule | undefined;
  labels: ReturnType<typeof useLayerInspection>['labels'];
  realSky: boolean;
  subunits: ReturnType<typeof useSubunits>;
  buildingsKey: string | null;
  accentGraphic: string;
  chosen: ChosenBuilding;
  setChosen: Dispatch<SetStateAction<ChosenBuilding>>;
  globalView: ReturnType<typeof useGlobalView>;
  study: ReturnType<typeof useStudyPlace>;
  pickPlace: (id: string) => void;
  introOpen: boolean;
  setIntroOpen: (open: boolean) => void;
  rows: Record<string, Row[]>;
  stopClock: () => void;
  onToggle: (mod: OdModule, on: boolean) => void;
}

/** The tools, cards and full-screen views that open over the app, each shown while its flag is on. */
export function ToolViews({ view, tools, travel, sky, dio, splitMod, labels, realSky, subunits, buildingsKey, accentGraphic, chosen, setChosen, globalView, study, pickPlace, introOpen, setIntroOpen, rows, stopClock, onToggle }: ToolViewsProps) {
  const { state, update, goTo, lang, place, theme, looks, mapInst, manifest, reducedMotion, story } = view;
  const { catalogOpen, setCatalogOpen, userDataOn, userDataOpen, setUserDataOpen, hengeOpen, setHengeOpen, joyOpen, closeJoy, profileOpen, setProfileOpen, profileLine, isovistOpen, setIsovistOpen, areaStatsOpen, setAreaStatsOpen, placeCardOpen, setPlaceCardOpen, askOpen, setAskOpen, setPlaceCardPick, placeCardAt, pickPlaceCard, pathOpen, setPathOpen, thenOpen, setThenOpen, modelOpen, setModelOpen, quizOpen, setQuizOpen, spheresOpen, setSpheresOpen } = tools;
  const { riding, setRiding, driving, walkOpen } = travel;
  const { space, closeSpace, skyAtCentre, setSkyAtCentre, closeSky, groundSky, setGroundSky, leaveGroundSky } = sky;
  const { diorama, closeDiorama, islandLine, dioramaModel } = dio;
  return (
    <>
    {splitMod && mapInst && state.split && (
      <SplitCompare main={mapInst} place={place} theme={theme} mod={splitMod} years={[state.epoch ?? state.split[0], state.split[1]]} labels={labels} lang={lang} onClose={() => update({ split: undefined, epoch: undefined })} />
    )}
    {story && state.cards?.length ? <SeriesFrame story={story} cards={state.cards} format={state.format} manifest={manifest} lang={lang} realClouds={realSky} hour={(() => { const c = current(place, state.t); return c.hours + c.minutes / 60; })()} /> : null}
    {space && <SpaceView when={space.at} focus={space.focus} lang={lang} reducedMotion={reducedMotion}
      colors={{ rim: theme.ui?.['accent-secondary'] ?? '#39a9ff', warm: theme.ui?.sun ?? '#ffd166' }} onClose={closeSpace} />}
    {groundSky && <GroundSkyBar sky={groundSky} lang={lang} timeZone={place.timezone} reducedMotion={reducedMotion} onChange={setGroundSky} labels={looks.skyLabels}
      onDome={TOOLS_ON ? () => setSkyAtCentre({ lng: groundSky.lng, lat: groundSky.lat, when: groundSky.when, figures: groundSky.figures }) : undefined} onLeave={leaveGroundSky} />}
    {looks.scan.enabled && mapInst && (() => {
      const inside = SCAN_INSIDE[looks.scan.inside];
      const mods = inside.modules.map((id) => allModules[id]).filter((md) => md && md.requires.every((r) => place.sources[r]));
      return mods.length ? <ScannerView key={`${place.id}|${looks.scan.inside}`} main={mapInst} place={place} theme={theme} insideTheme={inside.theme ? resolveTheme(inside.theme) : theme} modules={mods} look={looks.scan} reducedMotion={reducedMotion} lang={lang} /> : null;
    })()}
    {profileOpen && mapInst && <ProfileTool initial={profileLine} map={mapInst} lang={lang} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} onClose={() => setProfileOpen(false)} geology={state.modules.includes('geologie') ? `${place.id}/geology` : undefined} sources={placeDataSources(place, state.modules.includes('geologie') ? ['terrain', 'geology'] : ['terrain'])} />}
    {askOpen && mapInst && !state.photo && <Suspense fallback={null}><AskPanel key={place.id} map={mapInst} place={place} lang={lang} manifest={manifest} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} onClose={() => setAskOpen(false)} /></Suspense>}
    {placeCardOpen && mapInst && !state.photo && <Suspense fallback={null}><PlaceCard map={mapInst} place={place} lang={lang} t={state.t} manifest={manifest} at={placeCardAt} onPick={pickPlaceCard} onClose={() => { setPlaceCardOpen(false); setPlaceCardPick(null); }} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} /></Suspense>}
    {areaStatsOpen && mapInst && place.sources.services && <Suspense fallback={null}><AreaStatsTool map={mapInst} lang={lang} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} placeId={place.id} servicesUrl={place.sources.services.url} units={subunits} extracted={manifest?.services?.extracted} onClose={() => setAreaStatsOpen(false)} /></Suspense>}
    {isovistOpen && mapInst && <Suspense fallback={null}><IsovistTool map={mapInst} lang={lang} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} source={`${place.id}/buildings`} onClose={() => setIsovistOpen(false)} /></Suspense>}
    {pathOpen && mapInst && <Suspense fallback={null}><PathEditor map={mapInst} lang={lang} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} place={place.id} theme={theme.id} modules={state.modules} t={state.t} reducedMotion={reducedMotion} onClose={() => setPathOpen(false)} /></Suspense>}
    {thenOpen && mapInst && place.photos?.length ? <Suspense fallback={null}><PhotoThen map={mapInst} lang={lang} photos={place.photos} onClose={() => setThenOpen(false)} /></Suspense> : null}
    {modelOpen && mapInst && <Suspense fallback={null}><ModelExport map={mapInst} lang={lang} place={place} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} onClose={() => setModelOpen(false)} /></Suspense>}
    {quizOpen && mapInst && buildingsKey && <Suspense fallback={null}><QuizPanel map={mapInst} source={buildingsKey} lang={lang} color={accentGraphic} onClose={() => setQuizOpen(false)} /></Suspense>}
    {state.modules.includes('varfuri') && state.variant?.varfuri && !driving ? <Suspense fallback={null}><PeakLight place={place} at={state.variant.varfuri} t={state.t} lang={lang} eye={looks.viewshed.eye}
      onClose={() => { const { varfuri: _drop, ...rest } = state.variant ?? {}; update({ variant: rest }); }} /></Suspense> : null}
    {walkOpen && mapInst && place.walk && place.sources.walk ? <Suspense fallback={null}><WalkPanel map={mapInst} lang={lang} url={place.sources.walk.url} title={place.walk.title[lang]} color={accentGraphic} reducedMotion={reducedMotion} onClose={() => update({ walk: undefined })} /></Suspense> : null}
    {spheresOpen && mapInst && place.spheres?.length ? <Suspense fallback={null}><SpherePanel map={mapInst} lang={lang} spheres={place.spheres} color={accentGraphic} onClose={() => setSpheresOpen(false)} /></Suspense> : null}
    {/* The chosen building, its card and its actions (Profile from here, Copy link, What can be seen outside the public build) */}
    {chosen && chosen.list[chosen.i] && !state.photo && mapInst && <Suspense fallback={null}><BuildingSelection chosen={chosen} setChosen={setChosen} map={mapInst} lang={lang}
      onProfile={(at) => { tools.setProfileLine([at]); tools.setProfileOpen(true); }}
      onSeen={TOOLS_ON ? (at) => { mapInst.easeTo({ center: at, duration: reducedMotion ? 0 : 600 }); tools.setIsovistOpen(true); } : undefined}
      mods={state.modules.map((id) => allModules[id])} place={place} /></Suspense>}
    {riding && place.sources.ride && <RidePanel gpxUrl={dataUrl(place.sources.ride.url)} demo={place.sources.ride.url.includes('demo')} timeZone={place.timezone} lang={lang} reducedMotion={reducedMotion} onClose={() => setRiding(false)} />}
    {diorama && (diorama.view || place.sources.ortho) && <DioramaDialog fog={{ look: looks.fogHeight, color: skyFor(theme, sunAt(place, state.t)).fog }} gi={looks.gi} clouds={looks.clouds} island={looks.island.enabled ? { look: looks.island, strata: diorama.view?.strata ?? [], ground: diorama.view?.ground } : undefined} islandCaption={looks.island.enabled ? islandLine : undefined} box={diorama.view?.box ?? place.bbox} buildings={diorama.view?.buildings} water={looks.diorama.clearWater ? diorama.view?.ground?.water : undefined} model={diorama.view ? dioramaModel(diorama.view.box, diorama.when) : undefined} when={diorama.when} shifted={diorama.shifted} timeZone={place.timezone} place={place.name[lang]}
      orthoUrl={!diorama.view && place.sources.ortho ? dataUrl(place.sources.ortho.url) : undefined} climbingUrl={place.sources.climbing ? dataUrl(place.sources.climbing.url) : undefined} lang={lang} reducedMotion={reducedMotion} where={place} t={state.t} onClose={closeDiorama} />}
    <DuotoneFilter look={looks.duotone} />
    <VisionFilter mode={looks.vision.simulate} />
    {state.home && <div className="home-vignette" aria-hidden="true" />}
    {globalView.panelShown && <GlobeLayersPanel {...globalView.panel} />}
    {globalView.panelShown && study.card && <StudyPlaceCard lang={lang} card={study.card} onClose={study.close} onOpenExisting={(id) => { study.close(); pickPlace(id); }} />}
    {introOpen && <Suspense fallback={null}><IntroCard lang={lang} onClose={() => setIntroOpen(false)} /></Suspense>}
    {DEMO && <div className="demo-note" role="note">{text(lang, 'shell.demoNotPublic')}</div>}
    {joyOpen && mapInst && <JoyPlotDialog map={mapInst} place={place.name[lang]} lang={lang} look={looks.joy} paper={theme.palette.bg} ink={theme.palette.ink} accent={theme.ui?.['accent-graphic'] ?? theme.palette.accent} reducedMotion={reducedMotion} onClose={closeJoy} sources={placeDataSources(place, ['terrain'])} />}
    {state.variant?.zboruri && rows.zboruri ? (() => {
      const r = rows.zboruri.find((x) => x.id === state.variant?.zboruri);
      return r ? <Suspense fallback={null}><FlightCard flight={{ flight: (r.flight as string | null) ?? null, kind: String(r.kind ?? ''), category: (r.category as string | null) ?? null, day: String(r.day ?? ''), alt_max: typeof r.alt_max === 'number' ? r.alt_max : null }} lang={lang} onClose={() => { const { zboruri: _drop, ...rest } = state.variant ?? {}; update({ variant: rest }); }} /></Suspense> : null;
    })() : null}
    {/* eslint-disable-next-line react/purity -- the present moment, read where it is used */}
    {hengeOpen && <Suspense fallback={null}><HengePanel place={place} year={Number((state.t ?? new Date().toISOString()).slice(0, 4))} lang={lang} onClose={() => setHengeOpen(false)} onShow={(cam, t) => { stopClock(); update({ t }); goTo(cam, reducedMotion ? 0 : 3); }} /></Suspense>}
    {userDataOn && (userDataOpen || mapInst) && <Suspense fallback={null}><UserDataHost lang={lang} map={mapInst as never} open={userDataOpen} onClose={() => setUserDataOpen(false)} reducedMotion={reducedMotion} /></Suspense>}
    {catalogOpen && <Suspense fallback={null}><CatalogDialog lang={lang} onClose={() => setCatalogOpen(false)} place={place.id} activeIds={state.modules} onToggleModule={(id, on) => { const mod = allModules[id]; if (mod) onToggle(mod, on); }} /></Suspense>}
    {skyAtCentre && <SkyDialog when={skyAtCentre.when} lng={skyAtCentre.lng} lat={skyAtCentre.lat} place={place.name[lang]} lang={lang}
      reducedMotion={reducedMotion} accent={theme.ui?.['accent-secondary'] ?? '#39a9ff'} figuresOn={!!skyAtCentre.figures} shifted={!!skyAtCentre.shifted} timeZone={place.timezone} satellitesUrl={place.sources.satellites?.url} onClose={closeSky} />}
    </>
  );
}
