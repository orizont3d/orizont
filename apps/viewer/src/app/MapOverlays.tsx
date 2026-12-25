import { lazy, Suspense } from 'react';
import { privateLazy } from '../core/private-slots';
import { setPath } from '../core/fx';
import { type OdModule, type Row } from '../core/module';
import { PROFILE } from '../core/profile';
import { modules as allModules } from '../core/modules';
import { type DeviceClass } from '../core/device-class';
import { useLandmarks, useNeighbours, type Neighbour } from '../core/landmarks';
import { EdgeChips } from '../ui/EdgeChips';
import { openedFromStoryLink } from '../core/initial-state';
import { statText } from '../ui/format';
import { LiveFailNotice, MapLost, NullCard } from '../ui/MapNotices';
import type { ToolProps } from '../ui/ToolColumn';
import { SimpleTools } from '../ui/SimpleTools';
import { FirstRunTour } from '../ui/FirstRunTour';
import { PlaceHint } from '../ui/PlaceHint';
import { AdoptHost } from '../adopt/AdoptHost';
import { PUBLIC } from '../core/public-build';
import { TOOLS_ON, GeoIstoriePanel, MapDescriber, WeatherCard } from '../ui/incubator-tools';
import { clockLabel, placeTime } from '../core/time';
import type { Place, Theme } from '../core/types';
import { cascadeSourceRows } from '../core/layer-cascade/global-sources';
import { putStory, tourFor, type Story } from '../core/stories';
import type { ApplyStoryStep } from './story-step';
// Loaded only behind ?f=verificari-module (never in the public build, where MODULE_CHECKS is false), so the
// notice and the module checks it reads are not in the public bundle
const ModuleDataNotice = privateLazy('ModuleDataNotice');
import { moduleChecksOn } from '../core/module-checks-flag';
import { dataDay, type Manifest } from '@orizont3d/data/manifest';

// The visitor's pins, off without ?f=pini (core/pins-flag.ts); the panel is a lazy chunk fetched only with the flag
import { pinsOn } from '../core/pins-flag';
import type { PinsMapLike } from '../ui/pins-map';
const PINS = import.meta.env.VITE_PUBLIC !== '1' && typeof location !== 'undefined' && pinsOn(location.search);
const PinsPanel = privateLazy('PinsPanel');
// "Your data", the visitor's own file over any place or story, off without?f=fisierul-tau (core/fisierul-tau-flag.ts);
// the host is a lazy chunk fetched only with the flag, mounted with the map so the layers stay; it may add "Your data"
// as the last step of the place's tour (userdata/your-data-step.ts), played like a written story
import { fileOn } from '../core/fisierul-tau-flag';
import type { SyncMap } from '../userdata/sync';
const FILE = typeof location !== 'undefined' && fileOn(location.search);
const YourFileHost = lazy(() => import('../userdata/YourFile').then((m) => ({ default: m.YourFileHost })));
// The flood flow direction, off without ?f=curgere (core/flow-flag.ts); the panel is a lazy chunk fetched only with
// the flag
import { FLOW_FLAG, FLOW_PLACE } from '../core/flow-flag';
import type { FlowMapLike } from '../ui/flow-map';
const FlowPanel = privateLazy('FlowPanel');
// The old sheet on the terrain, off without ?f=epoci (core/epoci-flag.ts); the panel is a lazy chunk fetched only with
// the flag
import { EPOCI_FLAG, EPOCI_PLACE } from '../core/epoci-flag';
import type { EpociMapLike } from '../ui/epoci-map';
const EpociPanel = privateLazy('EpociPanel');
// The module contracts' notice, off without ?f=verificari-module (core/module-checks-flag.ts)
const MODULE_CHECKS = import.meta.env.VITE_PUBLIC !== '1' && typeof location !== 'undefined' && moduleChecksOn(location.search);
import { Loading, type LoadItem } from '../ui/Loading';
import { TornPaper } from '../ui/TornPaper';
import type { FxSource } from '../core/fx-sources';
import { DrawnPaper } from '../ui/DrawnPaper';
import { watercolourOf } from '../core/watercolour/look';
import { drawnBackfill } from '../core/drawn-reveal';
import { circleOnScreen, sheetWindowOnScreen } from '../map/sheet-window';
import { portalNow } from '../map/portal';
import { Compass } from '../ui/Compass';
import { CrowsPauseButton } from '../ui/CrowsPauseButton';
import { ZoomBurst } from '../ui/ZoomBurst';
import { TechOverlay } from '../ui/TechOverlay';
import { ParamCard } from '../ui/ParamCard';
import { MapLegend } from '../ui/MapLegend';
import { shownWidgets } from '../core/screen-widgets';
import { northArrowShown } from '../core/north-arrow';
import { pillText } from '../core/gloss-spheres';
import { vignetteCss } from '../core/grade';
import { dataUrl } from '@orizont3d/data/data';
import { telemetry } from '../core/hud';
import { scaleRatio } from '../core/plan';
import { text } from '../i18n';
import type { Dispatch, SetStateAction } from 'react';
import type { useMapMode } from './use-map-mode';
import type { useStepMapFx } from './use-step-map-fx';
import type { useSplatLayers } from './use-splat-layers';
import type { useTravel } from './use-travel';
import { AltitudeBar, Cartouche, GpuLayersHost, LiteNotice, NoiseVolumePanel, RevealCounter, SimulatorHud, TacticalHud, VedutaView, Viewfinder, WatercolourPaper } from './lazy-views';
import { GEO_FLAG, SIMPLE } from './link-flags';
import { Tools } from './Tools';
import type { AppView } from './view';
// With `?f=howto` the public tour starts by itself at the first plain visit
import { tourAutoAllowed } from '../core/howto-flag';

/** The paper looks laid over the map (watercolour, drawn sheet, torn edge) and the live vignette. */
export function MapPapers({ view, clipView, exportOpen, paperBackfill }: { view: AppView; clipView: boolean; exportOpen: boolean; paperBackfill: ReturnType<typeof drawnBackfill> | undefined }) {
  const { looks, theme, reducedMotion, mapInst, place } = view;
  return (
    <>
        {watercolourOf(looks).enabled && !clipView && !exportOpen && <Suspense fallback={null}><WatercolourPaper look={watercolourOf(looks)} reducedMotion={reducedMotion} /></Suspense>}
        {looks.drawn.enabled && !clipView && !exportOpen && <DrawnPaper look={looks.drawn} paper={looks.drawn.paper || theme.palette.bg} reducedMotion={reducedMotion} map={mapInst} placeId={place.id} place={place} backfill={paperBackfill} window={mapInst ? () => { const p = portalNow(mapInst); return p ? circleOnScreen(mapInst, p) : sheetWindowOnScreen(mapInst, theme); } : undefined} trees={{ mapped: place.sources.trees?.kind === 'pmtiles' ? `pmtiles://${dataUrl(place.sources.trees.url)}` : undefined, canopy: place.sources['trees-canopy']?.kind === 'pmtiles' ? `pmtiles://${dataUrl(place.sources['trees-canopy'].url)}` : undefined }} />}
        {looks.tear.enabled && <TornPaper look={looks.tear} paper={looks.tear.paper || theme.palette.bg} reducedMotion={reducedMotion} />}
        {looks.grade.vignetteLive && looks.grade.vignette > 0 && <div className="map-vignette" aria-hidden="true" style={{ background: vignetteCss(looks.grade) }} />}
    </>
  );
}

interface MapOverlaysProps {
  view: AppView;
  /** The map's copy of the place (its global layers filled while core/layer-cascade-flag.ts is on): the legend and the
   *  cartouche say the global sets it draws. */
  mapPlace: Place;
  /** The active layers, the one inspected and the rows in view per layer. */
  active: OdModule[];
  inspected: OdModule | undefined;
  rows: Record<string, Row[]>;
  loadItems: LoadItem[];
  /** The WebGL context is lost. */
  lost: boolean;
  /** `?f=descrie`: the map described in words for screen readers. */
  describing: boolean;
  device: DeviceClass;
  mode: ReturnType<typeof useMapMode>;
  /** The year the growth shows, null when no growth runs. */
  yearShown: number | null;
  gpuLayers: ReturnType<typeof useSplatLayers>['gpuLayers'];
  exportOpen: boolean;
  clipView: boolean;
  veduta: ReturnType<typeof useStepMapFx>['veduta'];
  landmarks: ReturnType<typeof useLandmarks>;
  neighbours: ReturnType<typeof useNeighbours>;
  travel: ReturnType<typeof useTravel>;
  fxSrc: FxSource[];
  stepIndex: number;
  shownPreset: string | null;
  widgets: ReturnType<typeof shownWidgets>;
  /** When the zoom burst started (0: none). */
  burstAt: number;
  flyToNeighbour: (n: Neighbour) => void;
  toolProps: ToolProps;
  simpleToolProps: ToolProps;
  narrowNow: boolean;
  film: string | null;
  setTune: Dispatch<SetStateAction<Partial<Theme>>>;
  /** The app's Play, for an adopted tool that plays a story written in the browser. */
  onPlay: (s: Story) => void;
  steps: { applyStep: ApplyStoryStep; endSteps: () => void };
  /** The place's own manifest (the module contracts read it). */
  placeManifest: Manifest | null;
}

/** What sits over the map inside the stage: the loading list, the notices, the instruments (HUDs, cartouche,
 *  compass, legend), the tool column and the adopted tools. */
export function MapOverlays({ view, mapPlace, active, inspected, rows, loadItems, lost, describing, device, mode, yearShown, gpuLayers, exportOpen, clipView, veduta, landmarks, neighbours, travel, fxSrc, stepIndex, shownPreset, widgets, burstAt, flyToNeighbour, toolProps, simpleToolProps, narrowNow, film, setTune, onPlay, steps, placeManifest }: MapOverlaysProps) {
  const { state, update, goTo, lang, place, theme, looks, mapInst, manifest, reducedMotion, story } = view;
  const { mapMode, exportHold, chooseMode } = mode;
  const { driving, vehicleNow, travelPick, travelExit } = travel;
  return (
    <>
        {/* While driving the view moves all the time and tiles load all the time: the list would never rest. */}
        {!driving && <Loading items={loadItems} lang={lang} />}
        {TOOLS_ON && describing && <Suspense fallback={null}><MapDescriber active={active} main={inspected} rows={rows} place={place} lang={lang} manifest={manifest} variant={state.variant} /></Suspense>}
        {(device.inApp || (device.lite && mapMode.source !== 'user')) && !state.photo && !exportHold && <Suspense fallback={null}><LiteNotice device={device} lang={lang} onMode={chooseMode} /></Suspense>}
        {yearShown !== null && !state.photo && (() => { const g = active.find((m) => m.epochs); return g?.epochs ? <Suspense fallback={null}><RevealCounter year={yearShown} label={g.epochs.label[lang]} size={looks.reveal.counterSize} /></Suspense> : null; })()}
        {gpuLayers.length > 0 && mapInst && !exportOpen && <Suspense fallback={null}><GpuLayersHost map={mapInst} layers={gpuLayers} commercial={PROFILE === 'commercial'} /></Suspense>}
        {GEO_FLAG && !state.photo && <Suspense fallback={null}><GeoIstoriePanel placeId={place.id} lang={lang} modules={state.modules} variant={state.variant?.['geo-istorie']} onVariant={(id, v) => update({ variant: { ...(state.variant ?? {}), [id]: v } })} /></Suspense>}
        {veduta && <Suspense fallback={null}><VedutaView key={veduta.id} veduta={veduta} imageUrl={dataUrl(veduta.url)} lang={lang} reducedMotion={reducedMotion} /></Suspense>}
        {looks.hud.tactical && <Suspense fallback={null}><TacticalHud mode={looks.hud.tacticalMode} reducedMotion={reducedMotion}
          title={[place.name[lang], story?.title[lang] ?? inspected?.title[lang]].filter(Boolean).join(' · ')}
          values={inspected ? inspected.stats(rows[inspected.id] ?? [], state.variant?.[inspected.id]).slice(0, 6).map((st) => ({ label: st.label[lang], value: statText(st, lang) })) : []}
          telemetry={telemetry(state.t ? placeTime(state.t, place.timezone) : null, state.cam ?? { lng: place.center[0], lat: place.center[1], ...place.camera })} /></Suspense>}
        {/* The simulator's HUD (fx.simulator.hud, the simulator themes only); UI only, never in a clip or an export */}
        {looks.simulator.enabled && looks.simulator.hud && !state.photo && !clipView && !exportOpen && <Suspense fallback={null}><SimulatorHud lang={lang} place={place} map={mapInst} t={state.t}
          sim={looks.simulator} facade={looks.realFacade.enabled ? { typeMix: looks.realFacade.typeMix, glassFromH: looks.realFacade.glassFromH > 0 ? looks.realFacade.glassFromH : looks.extrusion.glass.fromH > 0 ? looks.extrusion.glass.fromH : 25, glassShare: looks.realFacade.glassShare, panelShare: looks.realFacade.panelShare } : null}
          detailFrom={looks.buildingDetail.minZoom} streetFrom={looks.streetSurface.fromZoom} landmarks={landmarks}
          mode={driving ? (vehicleNow === 'plane' ? 'plane' : 'car') : 'map'} onMode={(m) => (m === 'map' ? travelExit() : travelPick(m))}
          onTime={(iso) => update({ t: iso })}
          onFly={(at) => goTo({ lng: at[0], lat: at[1], zoom: Math.max(16, state.cam?.zoom ?? 16), bearing: state.cam?.bearing ?? place.camera.bearing, pitch: state.cam?.pitch ?? place.camera.pitch }, reducedMotion ? 0 : 2)} /></Suspense>}
        {state.photo && looks.hud.viewfinder && <Suspense fallback={null}><Viewfinder size={looks.hud.viewfinderSize} inset={looks.hud.viewfinderInset} cross={looks.hud.viewfinderCross} /></Suspense>}
        {state.photo && looks.cards.cartoucheInApp && (
          <Suspense fallback={null}>
            <Cartouche title={story?.title[lang] ?? inspected?.title[lang] ?? place.name[lang]} place={place.name[lang]} clock={state.t} timeZone={place.timezone} cam={state.cam}
              projection={(state.projection ?? story?.projection) === 'globe' ? (text(lang, 'shell.globe')) : 'Web Mercator (EPSG:3857)'}
              sources={[...active.flatMap((m) => { const e = manifest?.[m.requires[0]]; return e ? [{ source: e.source, license: e.license }] : []; }), ...fxSrc.flatMap((s) => { const e = manifest?.[s.key]; return e ? [{ source: e.source, license: e.license }] : []; }), ...cascadeSourceRows([...active.flatMap((m) => [...m.requires, ...(m.optional ?? [])]), ...((theme.fx as { cityTrees?: { enabled?: boolean } } | undefined)?.cityTrees?.enabled ? ['trees-canopy'] : [])], mapPlace, lang)].filter((x, i, arr) => arr.findIndex((y) => y.source === x.source && y.license === x.license) === i)}
              look={looks.cards} lang={lang} plan={state.plan}
              legend={(() => { const k = story?.steps[stepIndex]?.key; return k?.items?.length ? { title: k.title?.[lang], items: k.items.map((it) => ({ color: it.color, label: it.label[lang] })) } : undefined; })()} />
          </Suspense>
        )}
        {state.plan && !state.photo && !driving && state.cam && (
          <p className="panel mono small" style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', margin: 0, padding: '4px 10px', zIndex: 2, letterSpacing: '0.08em' }}>
            PLAN · {scaleRatio(state.cam.lat, state.cam.zoom).label} <span className="muted">{text(lang, 'shell.atCenterApprox')}</span>
          </p>
        )}
        {state.modules.includes('zone-inundabile') && !state.photo && <LiveFailNotice id="arcgis" layer={allModules['zone-inundabile']?.title[lang] ?? ''} lang={lang} />}
        {looks.gloss.enabled && looks.gloss.pill && story && <p className="panel" aria-hidden="true" style={{ position: 'absolute', left: '50%', bottom: 'calc(var(--time-h, 120px) + 28px)', transform: 'translateX(-50%)', zIndex: 18, margin: 0, padding: '8px 18px', borderRadius: 999, background: '#ffffff', color: '#1a1a1a', font: '600 15px var(--font-ui)' }}>{pillText(story.day, story.challenge, lang)}</p>}
        {looks.techOverlay.enabled && <TechOverlay look={looks.techOverlay} />}
        {(state.modules.includes('marea-sunet') || state.modules.includes('suprafata-sunet') || (looks.noiseVolume.enabled && state.modules.includes('zgomot'))) && place.sources.noise && !state.photo && <Suspense fallback={null}><NoiseVolumePanel place={place} lang={lang} t={state.t} look={looks.noiseVolume} relief={looks.soundRelief} /></Suspense>}
        {looks.paramCard && <ParamCard place={place} t={state.t} layer={inspected?.title[lang]} look={shownPreset ? `${state.theme}/${shownPreset}` : state.theme} exposure={looks.light.exposure} clock={yearShown !== null ? String(Math.floor(yearShown)) : clockLabel(state.t, place.timezone)} />}
        {TOOLS_ON && !SIMPLE && widgets.includes('weather') && !state.photo && <Suspense fallback={null}><WeatherCard place={place} t={state.t} lang={lang} extracted={manifest?.clouds?.extracted} raised={looks.paramCard} bearing={state.cam?.bearing ?? 0} /></Suspense>}
        {burstAt > 0 && <ZoomBurst at={burstAt} reducedMotion={reducedMotion} />}
        {!SIMPLE && state.cam && (widgets.includes('compass') || (state.ui === undefined && !state.photo && northArrowShown(state.cam, state.projection))) && <Compass bearing={state.cam.bearing} lang={lang} />}
        {mapInst && !clipView && !exportOpen && <CrowsPauseButton map={mapInst} lang={lang} />}
        {widgets.includes('legend') && looks.hypso.enabled && mapInst && <Suspense fallback={null}><AltitudeBar map={mapInst} theme={theme} lang={lang} /></Suspense>}
        {widgets.includes('legend') && inspected && <MapLegend mod={inspected} place={mapPlace} theme={theme} lang={lang} variant={state.variant?.[inspected.id]} extracted={dataDay(manifest?.[inspected.requires[0]], lang)} />}
        {!SIMPLE && neighbours && !state.photo && !driving && !story && <EdgeChips neighbours={neighbours} cam={state.cam} lang={lang} onFly={flyToNeighbour} globe={state.projection === 'globe'} />}
        {/* the simple interface: the chips are the "Nearby towns" layer (Layers > Screen), off until switched on */}
        {SIMPLE && widgets.includes('towns') && neighbours && !state.photo && !driving && !clipView && <EdgeChips neighbours={neighbours} cam={state.cam} lang={lang} onFly={flyToNeighbour} globe={state.projection === 'globe'} forced />}
        {SIMPLE ? (!PUBLIC && !clipView && !exportOpen && !state.home && <SimpleTools {...simpleToolProps} narrow={narrowNow} />) : <Tools {...toolProps} />}
        {/* The one line on the first place a visit opens (public, no story over it) */}
        {PUBLIC && SIMPLE && !state.home && !state.story && !clipView && !exportOpen && !film && !state.photo && <PlaceHint lang={lang} buildings={!!place.sources.buildings} />}
        {SIMPLE && (!state.home || PUBLIC) && !clipView && !exportOpen && !film && !state.photo && <FirstRunTour lang={lang} auto={tourAutoAllowed(PUBLIC) && !state.story && !openedFromStoryLink()} />}
        {!state.home && !state.photo && <AdoptHost map={mapInst} lang={lang} place={place} modules={active} manifest={manifest} app={{ theme: state.theme, modules: state.modules, apply: update, tune: (path: string, v: unknown) => setTune((tn) => setPath(tn, path, v)), play: (s: Story) => { if (putStory(s)) onPlay(s); }, applyStep: steps.applyStep, endSteps: steps.endSteps, clipLooks: () => ({ tiltShift: looks.tiltShift, grade: looks.grade, duotone: looks.duotone, cardsLook: looks.cards, hud: looks.hud, revealLook: looks.reveal, nightVeil: looks.nightVeil, showTimecode: looks.timecode.enabled, drawn: looks.drawn.enabled, tear: looks.tear.enabled }) }} />}
        {PINS && mapInst && !state.home && !state.photo && !clipView && !exportOpen && !film && !story && <Suspense fallback={null}><PinsPanel map={mapInst as unknown as PinsMapLike} place={place.id} lang={lang}
          onGo={(lng, lat) => goTo({ lng, lat, zoom: Math.max(16, state.cam?.zoom ?? 16), bearing: state.cam?.bearing ?? place.camera.bearing, pitch: state.cam?.pitch ?? place.camera.pitch }, reducedMotion ? 0 : 1.6)} /></Suspense>}
        {FILE && mapInst && <Suspense fallback={null}><YourFileHost map={mapInst as unknown as SyncMap} lang={lang} reducedMotion={reducedMotion}
          story={state.home ? undefined : { place, base: () => tourFor(place.id), fallback: { theme: state.theme, modules: state.modules }, play: (s: Story) => { if (putStory(s)) onPlay(s); } }} /></Suspense>}
        {FLOW_FLAG.enabled && mapInst && place.id === FLOW_PLACE && !state.home && !state.photo && !clipView && !exportOpen && !film && !story && <Suspense fallback={null}><FlowPanel map={mapInst as unknown as FlowMapLike} place={place} lang={lang} reducedMotion={reducedMotion} /></Suspense>}
        {EPOCI_FLAG.enabled && mapInst && place.id === EPOCI_PLACE && !state.home && !state.photo && !clipView && !exportOpen && !film && !story && <Suspense fallback={null}><EpociPanel map={mapInst as unknown as EpociMapLike} place={place} lang={lang} /></Suspense>}
        {MODULE_CHECKS && !state.home && !state.photo && <Suspense fallback={null}><ModuleDataNotice modules={active} unknown={state.modules.filter((id) => !allModules[id] && !allModules[`${id}-${place.type}`])} place={place} manifest={placeManifest} lang={lang} /></Suspense>}
        {inspected && manifest && manifest[inspected.requires[0]]?.count === 0 && !state.photo && (
          <NullCard layer={inspected.title[lang]} place={place.name[lang]} lang={lang} />
        )}
        {lost && <MapLost lang={lang} />}
    </>
  );
}
