import { PUBLIC } from './core/public-build';
import { Suspense, useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { getClipReveal, subscribeClipReveal } from './core/clip-reveal';
import type { MapGeoJSONFeature } from 'maplibre-gl';
import { places, placeIds, resolveTheme, themeIds } from './core/config';
import { fxOf } from './core/fx';
import type { ViewshedInfo } from './map/viewshed-layer';
import type { Map as MLMap } from 'maplibre-gl';
import { activeModules, availableModules, openingModule, toggleModule, type OdModule, type Row } from './core/module';
import { splitByData, splitByLicence } from './core/layer-data';
import { splitByCascade } from './core/layer-cascade/resolve';
import { globalBase, withGlobalLayers } from './core/layer-cascade/global-sources';
// The global files' base from the build (VITE_GLOBAL_BASE, the R2 copy), else data/ next to the app.
const GLOBAL_BASE = globalBase();
// The public build reads only the published places' cuts (global-registry.json `public`); the dev build the local
// data/_global.
import { LAYER_CASCADE_FLAG } from './core/layer-cascade-flag';
import { modules as allModules } from './core/modules';
import { stories, storyById } from './core/stories';
import { clipShows } from './core/clip-shows';
import { useSubunits } from './core/subunits';
import { usePlaceData } from './core/place-warm';
import { useBoundary } from './core/boundary';
import { firstLink, isExportLink } from './core/lite-mode';
import { useLiteMap } from './map/use-lite';
import { FxDebug } from './ui/FxDebug';
import { setClip } from './map/clip-plan';
import { useLandmarks, useNeighbours, type Neighbour } from './core/landmarks';
import { initialState } from './core/initial-state';
import { useClockRun, useEpochRun } from './ui/use-clocks';
import { useGlobalView } from './ui/use-global-layers';
import { viewshedSpotFor } from './ui/viewshed-note';
import { mapLabel, viewSummary } from './ui/format';
import { describeOn } from './core/describe-view';
import { useFullscreen, usePhotoKey } from './ui/use-screen';
// The map's overlays hold the tool panels: imported here, where the tool panels were, to keep the stylesheet order.
import { MapOverlays, MapPapers } from './app/MapOverlays';
import type { ToolProps } from './ui/ToolColumn';
import { SimplePanels, useNarrowScreen } from './ui/SimplePanels';
import { useFrameKeys } from './ui/MapOnly';
// The tools that are not in the public build; TOOLS_ON is false there
import { TOOLS_ON } from './ui/incubator-tools';
import { tourFor } from './core/stories';
import { useStoryPageNav } from './app/use-story-page-nav';
import { usePlayed, useUnlocked } from './core/unlocked';
import type { AppState, Camera, HandoffCamera } from './core/types';
import { MapView } from './map/MapView';
import { useModuleOrder } from './ui/useModuleOrder';
import { Shell } from './ui/Shell';
import { introSeen } from './core/intro';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ErrorNotice } from './ui/ErrorNotice';
import type { ErrorRoute } from './core/errors';
import { DRAWN, drawnBackfill } from './core/drawn-reveal';
import { shownWidgets } from './core/screen-widgets';
import { prefersReducedMotion } from './core/motion';
import { useTemperature } from './ui/use-weather';
import { usePlan } from './map/use-plan';
import { useGpuTier, useQuality } from './map/quality';

import { DataView } from './app/lazy-views';
import { FXDEBUG, GPU_FLAGS, ORDER_FLAG, SIMPLE, inList } from './app/link-flags';
import { usePageSetup } from './app/use-page-setup';
import { useLookTuning } from './app/use-look-tuning';
import { useDeviceClass, useExportHold, useMapMode } from './app/use-map-mode';
import { useMapTheme, useShownTheme, useStepLook, useStepLookSync } from './app/use-shown-theme';
import { useThemeChase, useThemeCssVars, useUrlStateSync } from './app/use-page-sync';
import { useOpenStory } from './app/use-open-story';
import { useHomeGlobe } from './app/use-home-globe';
import { useLiveSnapshot } from './app/use-live-snapshot';
import { useStoryPlayback } from './app/use-story-playback';
import { useGoLink, useLinkQuery, usePlaceSearch, useSearchExamples, useStreetIndex } from './app/use-place-search';
import { useDevDataCheck, useTheatreDev } from './app/use-dev-checks';
import { FILM_STORY, FILM_TEXT, useFilmChrome } from './app/use-film-chrome';
import { useBuildingPick, useChosenLight } from './app/use-building-pick';
import { useStepTools } from './app/use-step-tools';
import { useStepMapFx } from './app/use-step-map-fx';
import { storyStepSwitch } from './app/story-step';
import { useStoryStepOnMap } from './app/use-story-step-on-map';
import { useDebugView, useFxSources, useLiveGrade, useSlideHold, useStdControls } from './app/use-map-effects';
import { useChromeInsets } from './ui/chrome-insets';
import { useLayerInspection } from './app/use-layer-inspection';
import { useSkyViews } from './app/use-sky-views';
import { useDiorama } from './app/use-diorama';
import { usePlaceReport } from './app/use-place-report';
import { useSplatLayers } from './app/use-splat-layers';
import { useMapLoading } from './app/use-map-loading';
import { useToolPanels } from './app/use-tool-panels';
import { useVideoExport } from './app/use-video-export';
import { useTravel } from './app/use-travel';
import { TimeBar } from './app/TimeBar';
import { buildToolProps } from './app/tool-props';
// The home screen comes before the side panels: the order of the imports is the order of the stylesheets.
import { HomeRing, HomeView } from './app/HomeScreen';
import { LayerInspector, LayerStack, StoryList } from './app/SidePanels';
import type { AppView } from './app/view';
import { SearchBox } from './app/SearchBox';
import { TopBar } from './app/TopBar';
import { StoryHud } from './app/StoryHud';
import { ToolViews } from './app/ToolViews';
import { ExportView } from './app/ExportView';
import { AppOverlays } from './app/AppOverlays';
import { text } from './i18n';
import { useGenStory } from './app/use-gen-story';
import { LOC_FLAG } from './core/loc-flag';
import { heldLoc, locVersion, subscribeLoc } from './core/loc-store';
import { LocPanel, LocWatch, loadLocView } from './app/lazy-views';
import { exposeStepState } from './app/step-probe';
import { DEFAULT_TERRAIN_EXAGGERATION, hasElevation, reliefByDefaultOn } from './core/default-relief';



export default function App() {
  const [state, setState] = useState<AppState>(initialState);
  // M4 (flag `loc`): a point's place is put in the places when it opens and again when its town is read (core/loc-open.ts)
  useSyncExternalStore(subscribeLoc, locVersion, locVersion);
  // A story may name its own language (`lang`): what it opens in when the link has no `l=` (the earthquake story is
  // Romanian first)
  const lang = state.lang ?? storyById(state.story)?.lang ?? (navigator.language.startsWith('ro') ? 'ro' : 'en');
  // eslint-disable-next-line react/use-memo -- read once, on the first render
  const reducedMotion = useMemo(prefersReducedMotion, []);
  const place = places[state.place];
  usePageSetup(lang, state.home, place);
  const { tuneOn, setTuneOn, presetName, tune, setTune } = useLookTuning(state.theme);
  const [statsOn] = useState(() => new URLSearchParams(window.location.search).get('stats') === '1');
  const [describing] = useState(() => describeOn(window.location.search));
  const mode = useMapMode();
  const { mapMode, setExportHold, lite, onTierSettled } = mode;
  const { stepLook, setStepLook, stepZoom, setStepZoom } = useStepLook();
  const { shownPreset, baseTheme, lookTheme, theme } = useShownTheme({ themeId: state.theme, presetName, tune, stepLook, stepZoom, lite, story: storyById(state.story) });
  // The look's values of the theme as shown (merged once per theme, core/fx.ts).
  const looks = fxOf(theme);
  // The snapshot's source joins the credits when the clouds, the rain or the snow come from it (points 2, 33).
  const realSky = (looks.clouds.mode !== 'off' && looks.clouds.source === 'real') || looks.precip.source === 'real' || looks.snow.cover === 'real';
  useThemeChase(theme);
  const themes = useMemo(() => themeIds.map((id) => resolveTheme(id)), []);
  // A layer resting on a level D source (licence not confirmed) is not offered on the public map, nor drawn from a
  // link's own layers; a story's step still draws it (core/layer-data.ts splitByLicence).
  const { shown: offeredAll, held: heldBack } = useMemo(() => splitByLicence(availableModules(allModules, place), place), [place]);
  const active = useMemo(
    () => activeModules(state.story ? state.modules : state.modules.filter((id) => !heldBack.some((h) => h.module.id === id)), allModules, place),
    [state.modules, state.story, place, heldBack],
  );
  const [rows, setRows] = useState<Record<string, Row[]>>({});
  const onFeatures = useCallback((byModule: Record<string, MapGeoJSONFeature[]>) => {
    setRows(Object.fromEntries(Object.entries(byModule).map(([id, feats]) => [id, allModules[id].rows(feats)])));
  }, []);



  useUrlStateSync(state);
  useThemeCssVars(theme);

  const update = (patch: Partial<AppState>) => setState((s) => ({ ...s, ...patch }));

  // The clock can run: from one local time to another over a few seconds (a story step with t2, or "play the day").
  // One clock drives the sun, the sky, the street lights and the hillshade, so this is the light animation.
  const clock = useClockRun(place.timezone, update);
  const { runClock, stopClock } = clock;
  // "Play the growth" (M3, the reveal by year): a counter runs from the first epoch to the last at fx.reveal.yearsPerSecond;
  // the buildings rise in their year (the Three reveal layer), the flat layers are cut at each epoch the counter passes,
  // and after a hold everything shows. Reduced motion: one epoch every 0.8 s, as before. In an export the frames bring
  // their own year (the exporter), so the live counter stays out of the way.
  const epochs = useEpochRun(looks.reveal, reducedMotion, update);
  const { setEpochRun, revealYear, runEpochs } = epochs;
  const revealMod = useMemo(() => active.find((m) => m.epochs && m.requires.includes('buildings')), [active]);
  // While a clip plays, the year is the clip's own (one master clock, core/clip-reveal.ts); otherwise the app's run
  const clipYearNow = useSyncExternalStore(subscribeClipReveal, getClipReveal, () => null);
  const yearShown = clipYearNow ?? revealYear;
  const reveal = useMemo(() => (yearShown !== null && revealMod ? { year: yearShown, mod: revealMod } : null), [yearShown, revealMod]);

  const onCamera = (cam: Camera) => update({ cam });

  // Camera requests for the map: a place switch or a story step.
  const [go, setGo] = useState<{ id: number; cam?: Camera; duration?: number; from?: HandoffCamera; delay?: number }>({ id: 0 });
  const goTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => setGo((g) => ({ id: g.id + 1, cam, duration, from, delay }));
  const onShellChange = (patch: Partial<AppState>) => {
    // Picking another place by hand leaves the story and flies to the place's default view, its 3D buildings on unless
    // the change names its own modules.
    if (patch.place && patch.place !== state.place) {
      setPlay(null);
      const opening = patch.modules ?? (places[patch.place] ? openingModule(availableModules(allModules, places[patch.place])) : []);
      update({ ...patch, modules: opening, story: undefined, q: patch.q }); goTo(); return;
    }
    update(patch);
  };

  // On the start globe the place's files wait for the visitor's interest (core/place-warm.ts)
  const { dataPlace, manifestPlace, live: placeLive } = usePlaceData(place, !!state.home);
  const { placeManifest, baseStory, playCut, playPitch, story, manifest, still, coverStill, play, setPlay } = useOpenStory(state, place, manifestPlace);
  // The background error notice belongs to a route (ui/ErrorNotice.tsx): the globe, a city, a story playing.
  const errorRoute: ErrorRoute = state.home ? 'home' : story && play ? 'story' : 'city';
  // A layer the pipeline found empty here (no OSM tree, no route) is not listed at all: only the layers we have
  // (core/layer-data.ts).
  const { shown: available, unmapped } = useMemo(() => splitByData(offeredAll, placeManifest), [offeredAll, placeManifest]);
  // Those layers go through the cascade (core/layer-cascade): a global copy the base map draws, or data unavailable
  // with the reason, listed apart in the layer panel. Empty where the place has its data (Cluj, Manhattan). A row the
  // map can draw has a checkbox. Both behind core/layer-cascade-flag.ts, off: the map draws the place itself and the
  // panel stays as it was.
  const mapPlace = useMemo(() => (LAYER_CASCADE_FLAG.enabled ? withGlobalLayers(place, placeManifest, { globalBase: GLOBAL_BASE, local: !PUBLIC }) : place), [place, placeManifest]);
  const cascadeRows = useMemo(() => { if (!LAYER_CASCADE_FLAG.enabled) return []; const c = splitByCascade(unmapped, place, placeManifest, { globalBase: GLOBAL_BASE, local: !PUBLIC }); return [...c.global.map((r) => ({ ...r, drawn: [...r.module.requires, ...(r.module.optional ?? [])].some((k) => !!mapPlace.sources[k]?.cascade) })), ...c.unavailable]; }, [unmapped, place, placeManifest, mapPlace]);
  const mapTheme = useMapTheme(theme, story);
  const [mapLocked, setMapLocked] = useState(true);
  // Which tool is open. The names are read by the tool buttons (app/tool-props.ts) and by the dialogs.
  const tools = useToolPanels(place.id);
  const { profileOpen, setProfileOpen, setProfileLine, isovistOpen, areaStatsOpen, setAreaStatsOpen, placeCardOpen, askOpen, pathOpen, thenOpen, modelOpen, quizOpen, spheresOpen } = tools;
  const { exporter, autoExport, exportOpen, setExportOpen } = useVideoExport();
  const travel = useTravel({ state, update, place, lang, setPlay, setExportOpen });
  const { driving, walkOpen } = travel;
  const device = useDeviceClass(lite, mapMode.reason);
  const home = useHomeGlobe({ state, setState, update, goTo, lang, burst: looks.burst, setPlay, stopClock });
  const { toggleBare, goHome, handoff, burstAt, pickPlace, when, quakes, study } = home;
  const { snapName, snapFile } = useLiveSnapshot(baseStory);
  const globalView = useGlobalView({ wanted: state.global, home: !!state.home, when, whenText: state.when, quakes, reducedMotion, lang, onWhen: (w) => update({ when: w }),
    clip: snapName ? { name: snapName, snapshot: snapFile?.name === snapName ? snapFile.snapshot : null } : undefined });
  const gd = globalView.draw;
  const liveGlobe = useMemo(() => (globalView.panelShown && gd ? { draw: gd, quakes: globalView.quakes } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the draw object is new at each render, its parts are not
    [globalView.panelShown, gd?.on, gd?.imageryDay, gd?.sats, gd?.wind, gd?.aircraft, gd?.fires, gd?.air, gd?.ships, globalView.quakes]);
  const sky = useSkyViews({ state, update, goTo, place, reducedMotion });
  const { setSpace, openSky, groundSky, setGroundSky, onSkySpot, cellPick, setCellPick } = sky;
  const dio = useDiorama({ state, place, theme, looks, lang, manifest });
  const { setDiorama, dioramaSource } = dio;
  const search = usePlaceSearch(place, placeManifest);
  const { askQ, openSearch, gazetteer, namesFor, setNamesFor } = search;
  useDevDataCheck(place, active);
  const streets = useStreetIndex(place, setNamesFor, placeLive);
  const searchExamples = useSearchExamples(manifest, gazetteer, lang);
  useExportHold(exportOpen, setExportHold);
  const { mapSplats, gpuLayers } = useSplatLayers(place);
  const { snapshot, report, setReport, openReport } = usePlaceReport({ state, place, looks, lang });
  const daysByPlace = Object.fromEntries(placeIds.map((id) => [id, new Set(stories.filter((s) => s.place === id && s.day > 0).map((s) => s.day)).size]));
  const { film, setFilm, chromeHeader } = useFilmChrome();
  const startTour = (id: string) => { const tour = tourFor(id); if (tour) onPlay(tour); };
  const [unlocked, unlock] = useUnlocked();
  const [played, markPlayed] = usePlayed();
  // While a tour plays the screen shows only what its clip will (the 16:9 clip's overlays over the map); `ui=full`
  // keeps the interface, and the slides, the export and the drive keep theirs.
  const clipView = !!(story && play && !play.paused && state.mode !== 'slides' && !state.uiFull && state.view === 'map' && !exportOpen && !driving);
  // a day opened here goes to the examples' story page (app/use-story-page-nav.ts; the old Story: `?f=story-vechi`, dev only)
  useStoryPageNav(story, state, still || exportOpen);
  const playback = useStoryPlayback({
    state, setState, update, goTo, place, reducedMotion, story, play, setPlay, clipView, stopClock, runClock, setEpochRun, runEpochs, unlock, markPlayed, setMapLocked, setStepLook, setStepZoom,
  });
  const { onExplore, onPlay, onStory, follow, moveTo } = playback;
  useGenStory(onPlay);   // ?f=generator&gen=<seed> (P5): off without the flag, never in the public build

  // The inspector shows one active module: the one picked in the layer stack, else the last one turned on.
  const [inspectId, setInspectId] = useState<string>();
  // The live viewshed (N9): from the point a click picked (the Sight module's variant), else the place's first viewpoint.
  const [viewshedInfo, setViewshedInfo] = useState<ViewshedInfo | null>(null);
  // Two years side by side (N14): the map instance for the second map to ride on, and the module with epochs shown.
  const [mapInst, setMapInst] = useState<MLMap | null>(null);
  const linkQuery = useLinkQuery({ state, update, goTo, place, lang, mapInst, namesFor, streets, gazetteer, openSearch, askQ });
  // The drawing order of the active modules, in the shared layer store and the link (`lo=`)
  const moduleOrder = useModuleOrder(ORDER_FLAG, state.modules, available, place.id, lang, mapInst);
  useSlideHold(mapInst, state.mode === 'slides' && !!play, mapLocked);
  useTheatreDev(mapInst);
  useDebugView(mapInst, looks);
  const splitMod = TOOLS_ON && state.split ? active.find((m) => m.epochs) : undefined;
  // eslint-disable-next-line react/preserve-manual-memoization -- the memo lists the fields it reads
  const viewshedSpot = useMemo(() => viewshedSpotFor(place, state.modules, state.variant?.vedere, looks.viewshed.eye, lang, state.variant?.varfuri), [place, state.modules, state.variant?.vedere, looks.viewshed.eye, lang, state.variant?.varfuri]);
  const [opacity, setOpacity] = useState<Record<string, number>>({});
  // A step may fade a module out / in (`opacity`, 0-1 per module id), a state of the layers already there, instead of
  // a module list that rebuilds them
  const [layersOpen, setLayersOpen] = useState(true);
  const narrowNow = useNarrowScreen();
  // MapLibre's own controls in the simple interface: on the city map only (not on the start globe, a film or a photo).
  const stdOn = SIMPLE && !!mapInst && !state.home && !film && !state.photo;
  useStdControls(mapInst, stdOn, lang, narrowNow);
  // The attribution's and the top bar's measured heights, for what is placed around them (ui/chrome-insets.ts).
  useChromeInsets();
  // The card at the first opening: only on a plain visit (a link with a story, a view or a clip skips it).
  const [introOpen, setIntroOpen] = useState(() => !SIMPLE && !introSeen() && !window.location.search && !window.location.hash);
  const [fullscreen, toggleFullscreen] = useFullscreen();
  // Plan mode: off while driving, which needs its own camera.
  usePlan(mapInst, !!state.plan && !driving, reducedMotion);
  // Automatic quality: off unless the theme or?tune turns fx.quality.auto on.
  useQuality(mapInst, looks.quality);
  // The GPU tier (core/gpu-tier.ts; ?gpu=low|mid|high) as a floor under that level, from the first frame.
  useGpuTier(mapInst, device, onTierSettled);
  useLiteMap(mapInst, lite, isExportLink(firstLink()));
  const buildingsKey = place.sources.buildings ? `${place.id}/buildings` : null;
  const accentGraphic = theme.ui?.['accent-graphic'] ?? theme.palette.accent;
  const toolOpen = profileOpen || isovistOpen || areaStatsOpen || placeCardOpen || askOpen || pathOpen || thenOpen || modelOpen || quizOpen || spheresOpen || walkOpen || driving;
  const { chosen, setChosen, chooseFrom } = useBuildingPick({ mapInst, buildingsKey, accentGraphic, toolOpen, story });
  // Neighbourhoods: the inspected layer's exact value per neighbourhood, in the labels and in the ranking.
  const subunits = useSubunits(dataPlace);
  const inspection = useLayerInspection({ active, inspectId, subunits, lang, story, rows });
  const { inspected, labels, exportLabels, yearDecades } = inspection;
  const fxSrc = useFxSources(looks, place);
  const outline = useBoundary(place, manifest);
  const landmarks = useLandmarks(dataPlace);
  const neighbours = useNeighbours(dataPlace);
  useGoLink({ state, update, goTo, place, subunits, landmarks, openSearch });
  const flyToNeighbour = (n: Neighbour) => goTo({ lng: n.lon, lat: n.lat, zoom: 13, bearing: state.cam?.bearing ?? 0, pitch: state.cam?.pitch ?? 45 }, 2);
  // The current step's marks on the map: in Play the step shown, in Explore the first step.
  const stepIndex = play ? play.step : 0;
  // The earlier drawings the Story paper bakes first, memoised: a new array on every render restarted the paper's
  // effect before it ever read the view (the sheet stayed blank in Story).
  const paperBackfill = useMemo(() => (story ? drawnBackfill(story.steps, stepIndex, DRAWN) : undefined), [story, stepIndex]);
  // The step's own look (preset, fx) also in Explore and Play, so they show what the clip will; the export sets it
  // per step itself.
  const stepOwn = story?.steps[stepIndex];
  // The clip's plan (which later steps use which effect), set while rendering, before the map's effects run.
  // eslint-disable-next-line react/void-use-memo -- kept as written: runs before the children render
  useMemo(() => setClip(story?.steps as never, stepIndex), [story, stepIndex]);
  useStepTools({ stepOwn, story, mapInst, place, theme, looks, reducedMotion, update, goTo, setProfileLine, setProfileOpen, setGroundSky });
  useChosenLight({ stepOwn, mapInst, buildingsKey, chosen, accentGraphic, quizOpen, looks });
  useStepLookSync(stepOwn, exportOpen, setStepLook, setStepZoom);
  const { veduta, setExportStep, setStepsDriven, mapOpacity, fx } = useStepMapFx({ story, stepIndex, mapInst, place, lang, manifest, exportOpen, opacity });
  const applyStoryStep = storyStepSwitch({ update, setStepLook, setStepZoom, setExportStep, exporter });
  const flyToSubunit = (lonlat: [number, number]) => goTo({ lng: lonlat[0], lat: lonlat[1], zoom: Math.max(13.5, state.cam?.zoom ?? 13.5), bearing: state.cam?.bearing ?? place.camera.bearing, pitch: state.cam?.pitch ?? place.camera.pitch }, 1.6);
  const onToggle = (mod: OdModule, on: boolean) => {
    update({ modules: toggleModule(state.modules, mod, allModules, on) });
    if (on) setInspectId(mod.id);
  };


  const { gl, sendGl, lost, onLoading, loadItems } = useMapLoading(active, lang);
  // On the globe the line says the globe, not the place and theme the map behind it keeps.
  const summary = viewSummary(!!state.home, place, theme, active.length, lang);
  const temperature = useTemperature(place.id, state.t, looks.weather.temperature);

  usePhotoKey(() => setState((s) => ({ ...s, photo: !s.photo })));
  // "?" opens the list of keys, Ctrl+\\ (Cmd+\\) hides every panel and tool but the map.
  const frameKeys = useFrameKeys();
  const { setHelpOpen } = frameKeys;
  // Cmd+K's "Open effect": Tune opens on that family
  const [tuneQuery, setTuneQuery] = useState('');

  useLiveGrade(mapInst, looks);
  const widgets = shownWidgets(state.ui, looks.hud.status);
  const { walkKeysOn, answeredAt, storyStep } = useStoryStepOnMap({ story, play, stepIndex, clipView, driving, exportOpen, mapInst, lang, manifest, reducedMotion, moveTo });
  // The story-step probe of the automatic test (app/step-probe.ts): only in the test build (OD_STEP_STATE=1), dropped from every other build.
  if (__OD_STEP_STATE__) exposeStepState({ state, story, play, stepIndex, stepLook, shownPreset, theme, looks: looks as unknown as Record<string, unknown>, active, mapOpacity, mapInst, lite, lost, stories, moveTo, tools, onStory });
  // The relief in 3D wherever the place has elevation tiles, on the explored map (core/default-relief.ts).
  const relief = reliefByDefaultOn({ lite, home: !!state.home, story: !!story, exporting: exportOpen });
  // F5: the effective exaggeration is the terrain module's (else the default relief's) times the tune's; the controls
  // speak the effective one.
  const terrainBase = (place.sources.terrain ? state.modules.map((id) => allModules[id]?.terrain).find((x): x is number => !!x) : undefined)
    ?? (relief && hasElevation(place) ? DEFAULT_TERRAIN_EXAGGERATION : undefined);
  const timeControl = <TimeBar state={state} update={update} goTo={goTo} place={place} lang={lang} looks={looks} playing={!!play} clock={clock} epochs={epochs} inspected={inspected} yearDecades={yearDecades} widgets={widgets} terrainBase={terrainBase} setTune={setTune} storyEvents={TOOLS_ON ? story?.timelineEvents : undefined} />;
  const toolProps = buildToolProps({ state, update, goTo, place, lang, looks, lite, story, tools, travel, layersOpen, setLayersOpen, fullscreen, toggleFullscreen, setHelpOpen, openSky, dioramaSource, setDiorama, buildingsKey, setChosen, chooseFrom, openReport, tuneOn, setTuneOn, setPlay, setExportOpen });
  // M4 (flag `loc`): a point's place shows its card where the story cards are, until its First tour opens.
  const locDeps = { home: !!state.home, pickPlace, setStartCard: home.setStartCard, lang };
  const locCard = LOC_FLAG.enabled && !state.home && !story && !!heldLoc(state.place);
  const searchPoint = LOC_FLAG.enabled ? (lat: number, lng: number) => { void loadLocView().then((m) => m.openPoint(lat, lng, { ...locDeps, home: false })); } : undefined;
  const storiesNode = driving ? null : /* the drive panel sits where the story cards are */
        locCard ? <Suspense fallback={null}><LocPanel key={state.place} placeId={state.place} lang={lang} deps={locDeps} onStory={onStory} /></Suspense> :
        <StoryList state={state} lang={lang} place={place} theme={theme} outline={outline} unlocked={unlocked} played={played} story={story} play={play} playback={playback} onToggle={onToggle} />;
  const layersNode = layersOpen && <LayerStack defaultRelief={relief && hasElevation(place) && !state.modules.some((id) => allModules[id]?.terrain)} state={state} update={update} lang={lang} place={place} theme={theme} moduleOrder={moduleOrder} available={available} cascade={cascadeRows} inspected={inspected} rows={rows} opacity={opacity} setOpacity={setOpacity} widgets={widgets} onToggle={onToggle} setInspectId={setInspectId} />;
  const inspectorNode = inspected && <LayerInspector state={state} update={update} lang={lang} place={place} mapPlace={mapPlace} theme={theme} looks={looks} inspected={inspected} active={active} rows={rows} manifest={manifest} inspection={inspection} subunits={subunits} story={story} cellPick={cellPick} viewshedInfo={viewshedInfo} openSky={openSky} flyToSubunit={flyToSubunit} setAreaStatsOpen={setAreaStatsOpen} setInspectId={setInspectId} />;
  // the simple interface: the questions go in the one search box, so no "Ask the map" tool
  const view: AppView = { state, update, goTo, lang, place, theme, looks, mapInst, manifest, reducedMotion, story, play };
  const simpleToolProps: ToolProps = { ...toolProps, onAsk: undefined };
  return (
    <>
    <Shell
      simplePanels={SIMPLE ? <SimplePanels lang={lang} narrow={narrowNow} playing={!!(story && play)} stories={storiesNode} layers={layersNode} inspector={inspectorNode} timeControl={timeControl} tools={simpleToolProps} /> : undefined}
      handoff={handoff}
      lang={lang}
      view={state.view}
      photo={state.photo}
      noScale={!widgets.includes('scale')}
      home={!!state.home}
      playing={!!(story && play)}
      reducedMotion={reducedMotion}
      homeView={<HomeView view={view} home={home} daysByPlace={daysByPlace} onPlay={onPlay} onStory={onStory} startTour={startTour} setSpace={setSpace} />}
      homeRing={<HomeRing view={view} home={home} onExplore={onExplore} live={liveGlobe} />}
      bare={!!state.bare} onBare={toggleBare}
      film={film === 'ask' || chromeHeader ? <></> : film ? (() => {
        // The one button, on the city, playing the story of its neighbours.
        const s7 = stories.find((x) => x.id === FILM_STORY[film]);
        return s7 ? <button type="button" className="film-cta" onClick={() => { const u = new URL(window.location.href); u.searchParams.delete('film'); window.history.replaceState(null, '', u); setFilm(null); onShellChange({ story: s7.id } as never); onPlay(s7); }}><span className="dot" aria-hidden="true" />{FILM_TEXT[lang]}</button> : null;
      })() : undefined}
      layersOpen={layersOpen}
      telemetry={state.projection ?? 'mercator'}
      summary={summary}
      topHud={<TopBar view={view} themes={themes} temperature={temperature} active={active} travel={travel} playback={playback} mode={mode} onShellChange={onShellChange} goHome={goHome} pickPlace={pickPlace} setPlay={setPlay} setHelpOpen={setHelpOpen}
            search={<SearchBox view={view} search={search} linkQuery={linkQuery} streets={streets} searchExamples={searchExamples} landmarks={landmarks} subunits={subunits} neighbours={neighbours} film={film} onShellChange={onShellChange} tools={tools} simpleToolProps={simpleToolProps} setTuneOn={setTuneOn} setTuneQuery={setTuneQuery} onPoint={searchPoint} />} />}
      map={<>
        {FXDEBUG ? <FxDebug map={mapInst} /> : import.meta.env.DEV && story?.id === '25-cer-cultural-cluj' ? <FxDebug map={mapInst} hidden /> : null}
        {/* Without WebGL no map can be made (MapLibre throws, and the whole page stopped): the rest of the app, the list view and the 2D notice saying why, stay. */}
        {device.lite !== 'no-webgl' && <MapView
          key={gl.epoch}
          snapshot={snapshot}
          dioramaSource={dioramaSource}
          onPick={(id, v) => {
            if ((state.variant ?? {})[id] === v) return;
            const { [id]: _drop, ...rest } = state.variant ?? {};
            update({ variant: v ? { ...rest, [id]: v } : rest });
          }}
          exporter={exporter}
          viewshed={viewshedSpot}
          onViewshed={setViewshedInfo}
          onMap={setMapInst}
          reveal={reveal}
          splats={GPU_FLAGS.splatGpu && !exportOpen ? [] : mapSplats}
          place={mapPlace}
          theme={mapTheme}
          lookTheme={lookTheme}
          modules={active}
          time={state.t}
          projection={state.projection}
          camera={state.cam}
          reducedMotion={reducedMotion}
          drift={!!play && !play.paused}
          follow={play ? follow : undefined}
          still={!!state.bare}
          home={!!state.home}
          moment={{ when, quakes: globalView.quakes }}
          globalLayers={globalView.draw}
          onSkySpot={(lng, lat) => { void onSkySpot(lng, lat); }}
          onCellPick={(id, lng, lat) => setCellPick({ id, lng, lat, place: place.id })}
          groundSky={groundSky}
          onGroundClick={(start) => setGroundSky((g) => (g ? { ...g, spin: start } : g))}
          cities={placeIds.filter(inList).map((id) => ({ id, name: places[id].name[lang], lng: places[id].center[0], lat: places[id].center[1], days: daysByPlace[id] ?? 0 }))}
          onPickCity={pickPlace}
          onGlobePoint={study.onPoint}
          labels={play ? undefined : story && exportOpen ? exportLabels : labels}
          opacity={mapOpacity}
          variant={state.variant}
          epoch={state.epoch}
          scene={state.scene}
          relief={relief}
          storyFx={fx}
          landmarks={landmarks}
          declutter={!!story && (clipView || exportOpen || storyStep !== null) && !clipShows(story).landmarks}
          effects={story?.effects}
          outline={outline}
          label={mapLabel(!!state.home, place, lang)}
          onCameraChange={onCamera}
          onFeatures={onFeatures}
          onLoading={onLoading}
          onContextLost={() => sendGl('lost')}
          onContextRestored={() => sendGl('restored')}
          go={go}
        />}
        <MapPapers view={view} clipView={clipView} exportOpen={exportOpen} paperBackfill={paperBackfill} />
      </>
      }
      loading={<MapOverlays view={view} mapPlace={mapPlace} active={active} inspected={inspected} rows={rows} loadItems={loadItems} lost={lost} describing={describing} device={device} mode={mode} yearShown={yearShown} gpuLayers={gpuLayers} exportOpen={exportOpen} clipView={clipView} veduta={veduta} landmarks={landmarks} neighbours={neighbours} travel={travel} fxSrc={fxSrc} stepIndex={stepIndex} shownPreset={shownPreset} widgets={widgets} burstAt={burstAt} flyToNeighbour={flyToNeighbour} toolProps={toolProps} simpleToolProps={simpleToolProps} narrowNow={narrowNow} film={film} setTune={setTune} onPlay={onPlay} steps={{ applyStep: (s, st) => { setStepsDriven(true); return applyStoryStep(s, st); }, endSteps: () => { setStepsDriven(false); setStepLook(null); setExportStep(null); } }} placeManifest={placeManifest} />}
      stories={storiesNode}
      layers={layersNode}
      inspector={inspectorNode}
      storyHud={story && play && <StoryHud view={view} story={story} play={play} playback={playback} layers={{ available, onToggle }} setPlay={setPlay} playCut={playCut} playPitch={playPitch} still={still} coverStill={coverStill} clipView={clipView} mapLocked={mapLocked} setMapLocked={setMapLocked} terrainBase={terrainBase} realSky={realSky} fxSrc={fxSrc} />}
      timeControl={timeControl}
      dataView={<Suspense fallback={null}><DataView active={active} rows={rows} place={place} theme={theme} lang={lang} manifest={manifest} summary={summary} describe={describing} onSky={TOOLS_ON ? (lng, lat) => openSky(lng, lat) : undefined} onClose={() => update({ view: 'map' })} /></Suspense>}
    />
    <ErrorBoundary lang={lang} part={text(lang, 'shell.aPanel')}>
    <Suspense fallback={null}>
    <ToolViews view={view} tools={tools} travel={travel} sky={sky} dio={dio} splitMod={splitMod} labels={labels} realSky={realSky} subunits={subunits} buildingsKey={buildingsKey} accentGraphic={accentGraphic} chosen={chosen} setChosen={setChosen} globalView={globalView} study={study} pickPlace={pickPlace} introOpen={introOpen} setIntroOpen={setIntroOpen} rows={rows} stopClock={stopClock} onToggle={onToggle} />
    <ExportView view={view} exportOpen={exportOpen} setExportOpen={setExportOpen} exporter={exporter} autoExport={autoExport} travel={travel} terrainBase={terrainBase} realSky={realSky} fxSrc={fxSrc} setStepLook={setStepLook} setExportStep={setExportStep} applyStoryStep={applyStoryStep} />
    <AppOverlays view={view} tools={tools} travel={travel} frameKeys={frameKeys} statsOn={statsOn} rows={rows} widgets={widgets} inspected={inspected} available={available} tuneOn={tuneOn} tuneQuery={tuneQuery} baseTheme={baseTheme} tune={tune} setTune={setTune} clipView={clipView} still={still} exportOpen={exportOpen} setExportOpen={setExportOpen} walkKeysOn={walkKeysOn} answeredAt={answeredAt} stepIndex={stepIndex} stepOwn={stepOwn} moveTo={moveTo} setPlay={setPlay} accentGraphic={accentGraphic} report={report} setReport={setReport} />
    </Suspense>
    </ErrorBoundary>
    <ErrorNotice lang={lang} route={errorRoute} routeKey={errorRoute === 'home' ? 'home' : errorRoute === 'story' ? `story:${story?.id}` : `city:${state.place}`} />
    {LOC_FLAG.enabled && <Suspense fallback={null}><LocWatch state={state} update={update} mapInst={mapInst} lang={lang} deps={locDeps} storyOpen={!!story} /></Suspense>}
    </>
  );
}
