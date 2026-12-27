// The map: MapLibre with the theme's basemap, the place's camera, the active modules' layers,
// the atmosphere driven by the hour, and the camera written back to the URL state.
import { cascadeKey } from '../core/layer-cascade/global-sources';
import { defaultClicksOn } from '../core/map-clicks';
import { watchContext } from '../core/context-recovery';
import { wireSound } from './sound-look';
import { wireEnergy } from './energy-look';
import { wireQuiz } from './quiz-look';
import { guardEaseFrames } from './ease-guard';
import { watchPaint } from './layer-dump';
import type { FeatureCollection } from 'geojson';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
// MapLibre 6 is ESM only, without a default export.
import { Map as MLMap, ScaleControl, addProtocol, setWorkerUrl, type MapGeoJSONFeature } from 'maplibre-gl';
import { liveOfSource, markLive } from '../core/live-status';
import { reliefNote, scaleCentreNote } from '../core/scale';
import { GLOBE_BELOW_ZOOM } from '../core/north-arrow';
// The worker's file name is chosen at runtime, so the bundler cannot see it; import it as a URL so it is shipped.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Protocol } from 'pmtiles';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Outline } from '../core/boundary';
import type { OdModule } from '../core/module';
import type { Camera, HandoffCamera, Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { setOrthoHaze } from './atmosphere';
import { applyOverrides, firstLabel, forgetOverrides, removeCarriageways } from './streets';
import { syncStyleCredit } from './style-credit';
import { touchedPaints } from '../core/override-cover';
import { setLandmarks, setSubunitLabels } from './place-labels';
import { setStoryFx } from './story-marks';
import { onMark, setMark } from '../core/marks';
// The start globe loads with the start screen (the entry's budget); once loaded it stays.
let homeGlobe: typeof import('./home-globe') | null = null;
const loadHomeGlobe = () => import('./home-globe').then((x) => (homeGlobe = x));
import { crossfadeTheme } from './theme-crossfade';
import { applyHide, hideOf } from './fx-off';
import { wireBuildingRise } from './building-rise';
import { wireMotionKit } from './motion-kit';
import { wireSheetFade } from './sheet-fade';
import { wireSeasonPaint } from './season-paint';
import { wireRing } from './ring-reveal';
import { wireParkGrow } from './park-grow';
import { wireSatellite } from './satellite-epochs';
import { clipProtocol, PROTOCOL as CLIP_PROTOCOL } from './coverage-tiles';
import { wireFloresti } from './floresti-look';
import { wireCensusWipe } from './census-wipe';
import { wireAsk } from './ask-look';
import { wireFlyingCars } from './flying-cars';
import { wireTerrainLift } from './terrain-lift';
import { wireUatFocus } from './uat-focus';
import { wireBaseLabels } from './base-labels';
import { wireOutline } from './outline-in';
import { wireCircleFill } from './circle-empty';
import { wireGreenDots } from './green-dots';
import type { Quake } from '../core/quakes';
import type { LiveViewshed, ViewshedInfo, ViewshedSpot } from './viewshed-layer';
import type { RevealLayer } from '../three/reveal-layer';

import { addLandmarkIcons } from './icons';
import { serveDonuts } from './donut-icons';
import { linkKnotHover } from './knot-hover';
import { CameraRig } from './rig';
import { fogFloor, latestOf, restretch, setThreeLayers, setWindows, windowsOf } from './three-layers';
import { addEffects, addModules, applyEpoch, applyOpacity, applyTime, moduleExtras, onStyle, onStyleLoad, reconcileModules, restyleModules, styleIn } from './style-layers';
import { setReliefByDefault } from '../core/terrain-scale';
import { drawnKeyOf, mapKeys, odShapeOf, planStep, type MapKeys } from './step-plan';
import { runStepPlan } from './step-run';
import { rebuildModeOf } from './rebuild-mode';
import { perfOn } from '../core/perf';
import { makeExporter, type MapExporter } from './exporter';
import { useGroundSky, useGroundSpin, useSkySpots } from './use-ground-sky';
import { useReveal } from './use-reveal';
import { useSplats } from './use-splats';
import { useCastelChei } from './use-castel-chei';
import { useTrails3D } from './use-trails-3d';
import { turisticTransformRequest } from './turistic/glyphs';
import { harta1918TransformRequest } from './harta1918/glyphs';
import { faceGlyphTransformRequest } from './face-glyphs';
import { useZoneDraw } from './zone-draw';
import { useRide } from './use-ride';
import { useCamera } from './use-camera';
import { useScaleFigure } from './figures';
import { useDimensions } from './dimensions';
import { useWatercolourMap } from './watercolour';
import { dimensionsOf } from '../core/dimensions';
import { dioramaOfView, groundBox, loadingStatus } from './view-queries';
import { useLiveViewshed } from './use-live-viewshed';
import { onUnitChart, onUnitFocus } from '../core/unit-focus';
import { carryOwn } from './clip-plan';
import { openingCamera } from '../core/opening-camera';
import { privateModule } from '../core/private-slots';

export type { MapExporter } from './exporter';

setWorkerUrl(workerUrl);
addProtocol('pmtiles', new Protocol().tile);
// A place source of kind raster-clip, its tiles clipped to its coverage (map/coverage-tiles.ts).
addProtocol(CLIP_PROTOCOL, clipProtocol);

interface Props {
  place: Place;
  theme: Theme;
  /** The theme before the generalization by the step camera's zoom (core/generalize.ts); `theme` is the one drawn. The
   *  look is keyed on this one, so a wide or close camera is a state of the kept layers (map/step-plan.ts). */
  lookTheme?: Theme;
  modules: OdModule[];
  /** Local time of the place, for the sun (ISO without zone). */
  time?: string;
  projection?: 'globe' | 'mercator';
  camera?: Camera;
  reducedMotion: boolean;
  /** A story is playing: the camera turns slowly between steps (never with reduced motion). */
  drift?: boolean;
  /** Scroll mode: the camera glides to this target with damping (jumps with reduced motion). */
  follow?: Camera;
  /** Neighbourhood labels with the inspected layer's value (name + value per feature); replaces the basemap's suburbs. */
  labels?: FeatureCollection;
  /** Opacity per raster module (0-1). */
  opacity?: Record<string, number>;
  /** Sub-view per module. */
  variant?: Record<string, string>;
  /** Epoch: layers with `epochs` are cut at this year. */
  epoch?: number;
  /** The story step's view (core/view-mode.ts); undefined = plain 3D. */
  scene?: import('../core/view-mode').Scene;
  /** The default relief: the 3D terrain where no active module asks for one and the place has elevation tiles
   *  (core/default-relief.ts reliefByDefaultOn). Off by default. */
  relief?: boolean;
  /** The story step's marks (focus halo, rings, callouts). */
  storyFx?: FeatureCollection;
  /** Landmarks of the place (icon + name at city zooms). */
  landmarks?: FeatureCollection | null;
  /** A clip plays or exports: the basemap's POI labels and the landmarks hidden (map/clip-declutter.ts). */
  declutter?: boolean;
  /** The start screen: globe, night lights, the curated cities pulsing; click one to pick it. */
  home?: boolean;
  /** The folded start: the globe holds the composed view, no slow turn. */
  still?: boolean;
  /** The real sky over the map, seen from the ground at a spot (the camera may tilt past the horizon). */
  groundSky?: { lng: number; lat: number; when: Date; glow: number | null; figures: boolean; spin: boolean } | null;
  /** In the sky-from-the-ground view, a click on the map: `start` = the slow turn should start (it was still). */
  onGroundClick?: (start: boolean) => void;
  /** A click on a cell of the quiet-and-stars layer: the spot, to go down there and look at its sky. */
  onSkySpot?: (lng: number, lat: number) => void;
  /** A click on a quiet-and-stars cell. */
  onCellPick?: (id: string, lng: number, lat: number) => void;
  /** The time machine on the start globe: the moment (null = now) and its earthquakes. */
  moment?: { when: Date | null; quakes: Quake[] };
  /** GLOBAL-VIEW F3 (?global=1): the layers drawn on the globe (daily imagery, night lights switch, satellites, wind). */
  globalLayers?: import('./global-layers-map').GlobalDraw;
  cities?: { id: string; name: string; lng: number; lat: number }[];
  onPickCity?: (id: string) => void;
  /** GLOBAL-VIEW F5 (?global=1): a click on the start globe that is not on a city, as a point (the "Study this place" card). */
  onGlobePoint?: (lng: number, lat: number) => void;
  /** Effects on top of the theme's (a story's `effects`), e.g. boundary-mask. */
  effects?: string[];
  /** The place outline, for the mask outside it. */
  outline?: Outline | null;
  label: string;
  onCameraChange: (cam: Camera) => void;
  /** Loading state of the active modules' first source: ready / loading / queued. */
  onLoading?: (status: Record<string, 'ready' | 'loading' | 'queued'>) => void;
  /** The WebGL context was lost (the browser took the GPU away); the shell shows the error state. */
  onContextLost?: () => void;
  /** The browser gave the WebGL context back (the app mounts the map again, core/context-recovery.ts). */
  onContextRestored?: () => void;
  /** Filled with a function that returns the next drawn frame as a JPEG data URL (the report's map). */
  snapshot?: { current: (() => Promise<string | null>) | null };
  /** Filled with a function that gives the diorama of the view: the square around the centre and its buildings. */
  dioramaSource?: { current: ((maxKm: number) => { box: [number, number, number, number]; buildings: import('../core/diorama-view').Footprint[]; strata?: string[]; ground?: import('./view-queries').Ground } | null) | null };
  /** A click picked a view of a module (its `pick`), or cleared it (undefined). */
  onPick?: (moduleId: string, variant: string | undefined) => void;
  /** The reveal by year (M3): the counter's year and the module with epochs it runs through; null = off. */
  reveal?: { year: number; mod: OdModule } | null;
  /** The map itself, once it exists (null when it goes): for the split compare that rides on it (N14). */
  onMap?: (m: MLMap | null) => void;
  /** The live viewshed (N9): look from this point, draped on the relief; null = none. */
  viewshed?: ViewshedSpot | null;
  /** The live viewshed's result as it arrives (km2 null while computing); null when it is off. */
  onViewshed?: (info: ViewshedInfo | null) => void;
  /** Filled with the frame-by-frame driver of the video export. */
  exporter?: { current: MapExporter | null };
  /** Gaussian splat captures standing on the map: loaded when in view from zoom 15. */
  splats?: import('../core/splats').SplatEntry[];
  /** Features of each active module drawn on screen, after every move. */
  onFeatures: (byModule: Record<string, MapGeoJSONFeature[]>) => void;
  /** A camera move request: a new id moves the map (to `cam`, or to the place's default view). */
  go: { id: number; cam?: Camera; duration?: number; from?: HandoffCamera; delay?: number };
}



/** The clip's declutter module has been loaded once (so leaving a clip gives the layers back). */
let declutterLoaded = false;

/** While a story's camera flies, a 3D buildings module is counted at most this often (its query stalls a frame). */
export const EXTRUSION_RECOUNT_MS = 5000;

// The look key's fx without the step's states (moved to map/step-plan.ts, kept here for its importers).
export { layoutFx } from './step-plan';

export function MapView({ still, place, theme, lookTheme, modules, time, projection, camera, reducedMotion, drift, follow, labels, opacity, variant, epoch, scene, relief = false, storyFx, landmarks, declutter = false, home, moment, globalLayers, cities, onPickCity, onGlobePoint, onSkySpot, onCellPick, groundSky, onGroundClick, effects, outline, label, onCameraChange, onFeatures, onLoading, onContextLost, onContextRestored, snapshot, dioramaSource, splats, exporter, onPick, viewshed, onViewshed, onMap, reveal, go }: Props) {
  // The ring reads the current place's admin sources.
  const placeNow = useRef(place); placeNow.current = place;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const rig = useRef<CameraRig | null>(null);
  const liveViewshed = useRef<LiveViewshed | null>(null);
  const revealLayer = useRef<RevealLayer | null>(null);
  const exportEpoch = useRef<number | undefined>(undefined);
  const onMapRef = useRef(onMap);
  onMapRef.current = onMap;
  const latestRelief = useRef(relief);
  latestRelief.current = relief;
  const latest = useRef({ onPick, place, theme, modules, time, projection, drift, labels, opacity, variant, epoch, storyFx, landmarks, declutter, effects, outline, reducedMotion, onCameraChange, onFeatures, onLoading, onContextLost, onContextRestored, groundSkyOn: !!groundSky });
  if (map.current) latestOf.set(map.current, { place, time, theme, modules, variant });
  // the default relief, read by the terrain of every module rebuild (map/style-layers.ts terrainWanted)
  if (map.current) setReliefByDefault(map.current, relief);
  latest.current = { onPick, place, theme, modules, time, projection, drift, labels, opacity, variant, epoch, storyFx, landmarks, declutter, effects, outline, reducedMotion, onCameraChange, onFeatures, onLoading, onContextLost, onContextRestored, groundSkyOn: !!groundSky };

  // While a story's camera flies the map is never idle: the count runs once a second instead of waiting for a rest that
  // does not come (it kept the previous view's numbers: "0 destinations" over thousands of points).
  const collectLater = useRef(0);
  // The 3D buildings' query is ~200 ms over a city view, so once a second
  // while the camera flies it stalled the frame every second (P95 ~205 ms on the step). While flying, a module drawn
  // with fill-extrusions is counted every EXTRUSION_RECOUNT_MS (at once while its count is empty), and on the rest.
  const lastFeatures = useRef<Record<string, MapGeoJSONFeature[]>>({});
  const countedAt = useRef<Record<string, number>>({});
  const collect = () => {
    const m = map.current;
    if (!m) return;
    window.clearTimeout(collectLater.current);
    if (rig.current?.active) collectLater.current = window.setTimeout(collect, 1000);
    const out: Record<string, MapGeoJSONFeature[]> = {};
    // In a steep view the top of the screen is sky: its corners project onto the ground nowhere near the view (or behind
    // the camera) and the query polygon folds, so a whole street of buildings counts as one. Query only the part of the
    // screen that sees the ground.
    const box = groundBox(m);
    const flying = !!rig.current?.active;
    for (const mod of latest.current.modules) {
      const layers = mod.layers(latest.current.theme, latest.current.variant?.[mod.id]).map((l) => `od:${l.id}`).filter((id) => m.getLayer(id));
      const kept = lastFeatures.current[mod.id];
      if (flying && kept?.length && layers.some((id) => m.getLayer(id)?.type === 'fill-extrusion') && performance.now() - (countedAt.current[mod.id] ?? 0) < EXTRUSION_RECOUNT_MS) { out[mod.id] = kept; continue; }
      out[mod.id] = layers.length ? m.queryRenderedFeatures(box, { layers }) : [];
      countedAt.current[mod.id] = performance.now();
    }
    lastFeatures.current = out;
    latest.current.onFeatures(out);
  };

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    const start = camera ?? { lng: place.center[0], lat: place.center[1], ...openingCamera(place) };
    const m = new MLMap({
      container: container.current,
      style: theme.basemap.style,
      center: [start.lng, start.lat],
      zoom: start.zoom,
      pitch: start.pitch,
      bearing: start.bearing,
      maxPitch: 85,
      attributionControl: { compact: false },
      // Our own fonts' glyphs from the app (map/turistic/glyphs.ts); the rest untouched. A stack that starts with our
      // own face (the water names) asks the server for its fallback (map/face-glyphs.ts).
      transformRequest: (u, t) => turisticTransformRequest(u, t) ?? harta1918TransformRequest(u, t) ?? faceGlyphTransformRequest(u, t),
    });
    // MapLibre 6 runs an ease's frame
    // callback that a stop() inside the same frame already orphaned (an ease started from a move handler re-queues it);
    // the orphan then calls the deleted _onEaseFrame. The callback is guarded: an orphaned frame does nothing.
    guardEaseFrames(m);
    // Dev only, `&debugLayers=1`: who writes each paint property (map/layer-dump.ts).
    watchPaint(m);
    m.addControl(new ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
    // The live services' answers as this browser sees them (the data catalog's Live part).
    const liveOf = (sid?: string) => (sid ? liveOfSource(sid, m.getSource(sid)?.type) : null);
    m.on('data', (e) => { if (e.dataType === 'source' && 'tile' in e && e.tile) { const id = liveOf(e.sourceId); if (id) markLive(id, true); } });
    m.on('error', (e) => { const id = liveOf((e as { sourceId?: string }).sourceId); if (id) markLive(id, false); });
    // A scale bar means nothing on the globe (it varies with latitude and with the distance from the centre): hidden
    // below zoom 5.
    // On a view tilted past 15 degrees it stays, with "at center" after it (the scale holds at the centre only).
    const scaleShown = () => {
      const el = m.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-scale');
      if (!el) return;
      el.style.display = m.getZoom() < GLOBE_BELOW_ZOOM ? 'none' : '';
      const lang = document.documentElement.lang === 'ro' ? 'ro' : 'en';
      // Beside "at center", the terrain's vertical exaggeration when it is not 1 (the relief's honesty note)
      const note = [scaleCentreNote(m.getPitch(), lang), reliefNote(m.getTerrain()?.exaggeration, lang)].filter(Boolean).join(' · ');
      if (note) { el.dataset.note = note; el.title = note; } else { delete el.dataset.note; el.removeAttribute('title'); }
    };
    m.on('zoom', scaleShown);
    m.on('pitch', scaleShown);
    m.on('terrain', scaleShown);
    m.once('load', scaleShown);
    rig.current = new CameraRig(m);
    // The video export drives the map frame by frame: an exact canvas size, a camera and a clock per frame, then the
    // frame is drawn into the clip once every tile of it has arrived.
    if (exporter) {
      exporter.current = makeExporter(m, {
        stopRig: () => rig.current?.stop(),
        reveal: () => revealLayer.current,
        now: () => latest.current,
        epoch: exportEpoch,
      });
    }
    if (dioramaSource) dioramaSource.current = (maxKm) => dioramaOfView(m, latest.current.place.id, maxKm);
    if (snapshot) snapshot.current = () => new Promise((resolve) => {
      m.once('render', () => { try { resolve(m.getCanvas().toDataURL('image/jpeg', 0.9)); } catch { resolve(null); } });
      m.triggerRepaint();
    });
    const hideRe = hideOf(location.search);
    wireBuildingRise(m);
    wireMotionKit(m);
    wireSheetFade(m);
    wireSeasonPaint(m);
    wireRing(m, () => placeNow.current);
    wireParkGrow(m, () => placeNow.current);
    wireSatellite(m, () => placeNow.current);
    // `?bench=1` only: the network bench (its own chunk, never in the entry).
    if ((window as unknown as { __odBenchOn?: boolean }).__odBenchOn) void import('./net-bench').then((b) => b.startBench(m, () => placeNow.current, () => rig.current?.stop()));
    wireFloresti(m, () => placeNow.current);
    wireCensusWipe(m, () => placeNow.current); wireAsk(m, () => placeNow.current); wireSound(m); wireEnergy(m); wireQuiz(m);
    wireFlyingCars(m);
    wireTerrainLift(m);
    wireUatFocus(m);
    wireBaseLabels(m);
    wireOutline(m);
    wireCircleFill(m);
    wireGreenDots(m);
    serveDonuts(m);
    linkKnotHover(m, () => latest.current.place.id);
    // setStyle drops our layers; put them back every time a style finishes loading.
    m.on('style.load', () => {
      const { place: p, theme: t, modules: mods } = latest.current;
      // The style's own paints kept before a theme overrides them (restored at an in-place theme change).
      basePaint.current.clear();
      forgetOverrides(m);
      keepBasePaints(m, t);
      applyOverrides(m, t);
      // The credit the theme's license asks for on the map beyond the tiles' own (Voyager: CARTO).
      syncStyleCredit(m, t);
      addEffects(m, p, t, latest.current.effects, latest.current.outline);
      addModules(m, p, t, mods, latest.current.labels, latest.current.variant, latest.current.epoch, latest.current.storyFx);
      drawnWith.current = t;
      liveViewshed.current?.redraw(t);
      void setWindows(m, p, t, mods, firstLabel(m)).then(() => applyTime(m, p, t, latest.current.time));
      void setThreeLayers(m, p, t, mods);
      applyOpacity(m, t, mods, latest.current.opacity, p);
      applyTime(m, p, t, latest.current.time);
      if (latest.current.projection) m.setProjection({ type: latest.current.projection });
      // `?hide=<regex>` (captures): the matching layers off, again when layers come back after an idle.
      applyHide(m as never, hideRe);
    });
    if (hideRe) m.on('idle', () => applyHide(m as never, hideRe));
    // The list follows the map: every time it settles (moved, data loaded, layers changed), recount what is drawn.
    m.on('idle', collect);
    m.on('idle', () => { fogFloor(m); restretch(m); });
    // Readiness for capture scripts: <html data-map-idle="1"> once the map has drawn everything it was asked.
    m.on('idle', () => { document.documentElement.dataset.mapIdle = '1'; });
    for (const ev of ['movestart', 'dataloading', 'styledata'] as const) m.on(ev, () => { document.documentElement.dataset.mapIdle = '0'; });
    // With &perf=1, what keeps the map from idling, counted (numbers only, for
    // scripts/check-idle.mjs): the style changes, the sources loading by id, the frames drawn
    if (new URLSearchParams(location.search).get('perf') === '1') {
      const idle = { styledata: 0, dataloading: {} as Record<string, number>, render: 0, idle: 0 };
      (window as unknown as { __odIdle?: unknown; __odMap?: unknown }).__odIdle = idle;
      // The map itself, for the numbers-only probes (scripts/probe-layers.mjs: which layers, their paint)
      (window as unknown as { __odMap?: unknown }).__odMap = m;
      m.on('styledata', () => { idle.styledata++; });
      m.on('dataloading', (e) => { const id = (e as { sourceId?: string }).sourceId ?? (e as { dataType?: string }).dataType ?? '?'; idle.dataloading[id] = (idle.dataloading[id] ?? 0) + 1; });
      m.on('render', () => { idle.render++; });
      m.on('idle', () => { idle.idle++; });
      // which calls change the style while nothing moves (a layer moved, a filter or property set again)
      const calls: Record<string, number> = {}; (idle as unknown as { calls: Record<string, number> }).calls = calls;
      for (const fn of ['moveLayer', 'setFilter', 'setLayoutProperty', 'setPaintProperty', 'addLayer', 'removeLayer', 'addImage', 'updateImage', 'removeImage', 'setSky', 'setLight', 'setTerrain', 'setProjection', 'addSource', 'removeSource', 'setLayerZoomRange', 'setGlobalStateProperty', 'setSprite', 'setGlyphs', 'setStyle'] as const) {
        if (typeof (m as unknown as Record<string, unknown>)[fn] !== 'function') continue;
        const orig = (m as unknown as Record<string, (...a: unknown[]) => unknown>)[fn].bind(m);
        (m as unknown as Record<string, unknown>)[fn] = (...a: unknown[]) => { const k = `${fn} ${typeof a[0] === 'string' ? a[0] : ''}${fn.startsWith('set') && typeof a[1] === 'string' ? ` ${a[1]}` : ''}`; calls[k] = (calls[k] ?? 0) + 1; return orig(...a); };
      }
    }
    // Loading list: for each active module, is its first source there and loaded?
    // Only when something changed: a moving camera loads tiles all the time, and each call re-renders the panels.
    let reported = '';
    const report = () => {
      const { place: p, modules: mods, onLoading: cb } = latest.current;
      if (!cb) return;
      const status = loadingStatus(m, p.id, mods);
      const key = JSON.stringify(status);
      if (key === reported) return;
      reported = key;
      cb(status);
    };
    m.on('sourcedata', report);
    m.on('idle', report);
    watchContext(m, (e) => (e === 'lost' ? latest.current.onContextLost?.() : latest.current.onContextRestored?.()));
    let timer = 0;
    m.on('moveend', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const c = m.getCenter();
        latest.current.onCameraChange({ lng: c.lng, lat: c.lat, zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() });
      }, 300);
      // With the traffic or the bloom on, the map repaints every frame and is never idle: count a moment after the move
      // as well (before: "0 buildings in view" stayed on the night themes until something else settled the map).
      window.clearTimeout(collectLater.current);
      // The same for the fog's floor and the tint's stretch, which otherwise wait for an idle that never comes.
      collectLater.current = window.setTimeout(() => { collect(); fogFloor(m); restretch(m); }, 900);
    });
    map.current = m;
    setReliefByDefault(m, latestRelief.current);
    // The map in the console as window.__odMap
    if (import.meta.env.DEV) (window as unknown as { __odMap?: unknown }).__odMap = m;
    onMapRef.current?.(m);
    return () => { window.clearTimeout(timer); rig.current?.dispose(); rig.current = null; onMapRef.current?.(null); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The theme crossfade: before the new theme reaches the map, its old frame goes over it and fades out. The
  // seconds are the larger of the two themes' (a value tuned on the old theme counts).
  const swapSeconds = useRef(fxOf(theme).motion.themeSwap);
  const swapTheme = useRef(theme.id), prevTheme = useRef(theme);
  useLayoutEffect(() => {
    if (swapTheme.current === theme.id) return;
    swapTheme.current = theme.id;
    const m = map.current, prev = prevTheme.current;
    prevTheme.current = theme;
    const seconds = Math.max(swapSeconds.current, fxOf(theme).motion.themeSwap);
    if (m && !reducedMotion) crossfadeTheme(m, seconds);
    // The same basemap style is repainted in
    // place, no reload (a reload stalled the step): the old theme's paints go back to the style's own, kept when first
    // overridden (core/override-cover.ts touchedPaints), then the new theme's overrides are applied.
    if (m && prev.basemap.style === theme.basemap.style && m.getStyle()) {
      const ids = m.getStyle().layers.map((l) => l.id);
      for (const key of touchedPaints(prev, ids)) {
        const [id, prop] = key.split('|');
        if (basePaint.current.has(key) && m.getLayer(id)) { try { m.setPaintProperty(id, prop as never, basePaint.current.get(key) as never); } catch { /* not for this layer */ } }
      }
      keepBasePaints(m, theme);
      applyOverrides(m, theme);
      syncStyleCredit(m, theme);
    }
  }, [theme, reducedMotion]);
  /** The style's own value of every paint `t` overrides, kept the first time (before the override). */
  const basePaint = useRef(new Map<string, unknown>());
  const keepBasePaints = (m: MLMap, t: Theme) => {
    for (const key of touchedPaints(t, m.getStyle().layers.map((l) => l.id))) {
      if (basePaint.current.has(key)) continue;
      const [id, prop] = key.split('|');
      if (m.getLayer(id)) { try { basePaint.current.set(key, m.getPaintProperty(id, prop as never)); } catch { /* not for this layer */ } }
    }
  };
  useEffect(() => { swapSeconds.current = fxOf(theme).motion.themeSwap; });

  // Theme change: swap the basemap style (the effects and modules come back on style.load). The same style URL is
  // never set again: MapLibre would diff it, dropping our layers without a style.load to put them back.
  const styleUrl = useRef(theme.basemap.style);
  useEffect(() => {
    if (styleUrl.current === theme.basemap.style) return;
    styleUrl.current = theme.basemap.style;
    const m = map.current, url = theme.basemap.style;
    if (!m) return;
    // The frame of the style that goes is kept for the wipe over the one that comes (map/style-wipe.ts).
    // MapLibre diffs the two styles and its diff took
    // away every source the new style does not name (the place's buildings, trees, streets: the Three layers that read
    // them went blank until the tiles came again) and the terrain (the whole relief rebuilt). Both carried over; the
    // custom layers are not part of the diff and stay mounted (their GPU state kept).
    const keep = { transformStyle: carryOwn };
    if (fxOf(theme).styleWipe.enabled) void privateModule('styleWipe').then((w) => (w ? w.captureThen(m, () => m.setStyle(url, keep)) : m.setStyle(url, keep)));
    else m.setStyle(url, keep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.basemap.style]);

  // The module list, the look, the zoom's generalization and the street trees' rows: one plan per change
  // (map/step-plan.ts, tested on every launch story in step-reload.test.ts). The look is keyed on the theme before the
  // generalization, so a wide or close camera restyles the kept layers in place, and a new theme rebuilds once.
  // `?rebuild=legacy` (map/rebuild-mode.ts): as before.
  const moduleKey = modules.map((mod) => `${mod.id}:${variant?.[mod.id] ?? ''}`).join(',');
  const rebuild = useRef(rebuildModeOf(window.location.search)).current;
  // the `od:` layers the theme as drawn asks for (their ids, types and sources): a step's fx that keeps them is a state
  const odShape = useMemo(() => (rebuild === 'state' ? odShapeOf(modules, theme, variant) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moduleKey, theme, rebuild]);
  // The place's key carries what its global layers draw (filled once its manifest came), so the modules are drawn once
  // more then; '' for a place with its data, and always while core/layer-cascade-flag.ts is off.
  const cascadeNow = cascadeKey(place);
  const keys = mapKeys(theme, moduleKey, cascadeNow ? `${place.id}|${cascadeNow}` : place.id, lookTheme ?? theme, rebuild, odShape);
  const prevKeys = useRef<MapKeys | null>(null);
  /** The theme the module layers were last drawn with (the "from" of an in-place restyle). */
  const drawnWith = useRef<Theme | null>(null);
  /** A module rebuild waiting for the style (its undo). */
  const pendingModules = useRef<(() => void) | null>(null);
  // The drive controller loads after the map (budget, 2B): the handle and the vehicle's look wait for it.
  const vehicleRef = useRef<((look: Partial<import('../three/vehicle-layer').VehicleLook>) => void) | null>(null);
  const driveMod = useRef<typeof import('./drive-controller') | null>(null);
  /** A step planned while the style loads, checked at its load (map/step-run.ts; its undo). */
  const pendingLook = useRef<(() => void) | null>(null);
  useEffect(() => () => { pendingModules.current?.(); pendingLook.current?.(); }, []);
  useEffect(() => {
    const m = map.current;
    const prev = prevKeys.current;
    const plan = planStep(prev, keys, rebuild);
    if (!m) return;
    prevKeys.current = keys;
    const modulesChanged = !prev || prev.modules !== keys.modules || prev.place !== keys.place;
    // The effects whose look is fixed when added (step-plan.ts FIXED_EFFECT_FX) go, to come back with the new look, only
    // when their inputs changed ('state'; a look rebuild always takes them away itself).
    const fixedGo = () => {
      if (rebuild !== 'state' || (prev && prev.effects === keys.effects)) return;
      removeCarriageways(m);
      for (const l of m.getStyle().layers) if (/^fx:(halo-|hillshade$|hypso$|story-|suburb$|subunit)/.test(l.id)) m.removeLayer(l.id);
    };
    // Active modules or palette change: redraw the effects and the module layers, then light the scene for the hour.
    // isStyleLoaded() is also false while tiles are still coming in (after a click that changed a view, say), and
    // 'idle' may not come while something animates: what matters is only that the style itself is in, so layers can
    // be added; until then the change waits for the style, instead of being dropped.
    const modulesNow = () => {
      pendingModules.current?.();
      let gone = false;
      const apply = () => {
        if (gone) return;
        const { place: p, theme: t, modules: mods, effects: fx, outline: ol, labels: lb, variant: v, epoch: ep, storyFx: sf, opacity: op, time: tm } = latest.current;
        addEffects(m, p, t, fx, ol);
        addModules(m, p, t, mods, lb, v, ep, sf);
        drawnWith.current = t;
        liveViewshed.current?.place();
        applyOpacity(m, t, mods, op, p);
        void setWindows(m, p, t, mods, firstLabel(m)).then(() => applyTime(m, p, t, tm));
        void setThreeLayers(m, p, t, mods);
        applyTime(m, p, t, tm);
        window.clearTimeout(collectLater.current);
        collectLater.current = window.setTimeout(collect, 1500);
      };
      const undo = onStyleLoad(m, apply);
      pendingModules.current = () => { gone = true; undo(); };
    };
    // A tuned look (the ?tune=1 panel, a preset), a step's own look, a new theme: the street, glow and relief layers and
    // the module layers come back with their new values; the windows, lamps, edges, light and vehicle take them in place.
    const lookNow = () => {
      if (!styleIn(m)) return;
      const { place: p, theme: t, effects: fx, outline: ol, modules: mods, labels: lb, variant: v, epoch: ep, storyFx: sf, opacity: op, time: tm } = latest.current;
      // The layers whose look is fixed when added go and come back; the rest takes the new values in place.
      removeCarriageways(m);
      for (const l of m.getStyle().layers) if (/^fx:(halo-|hillshade$|hypso$|story-|suburb$|subunit)/.test(l.id)) m.removeLayer(l.id);
      addEffects(m, p, t, fx, ol);
      addModules(m, p, t, mods, lb, v, ep, sf);
      drawnWith.current = t;
      applyOpacity(m, t, mods, op, p);
      windowsOf.get(m)?.setLook(fxOf(t));
      homeGlobe?.refreshHomeLook(m, t);
      // 'state': one rebuild covers a new module list in the same pass (what the modules' own rebuild adds)
      if (rebuild === 'state' && modulesChanged) {
        liveViewshed.current?.place();
        void setWindows(m, p, t, mods, firstLabel(m)).then(() => applyTime(m, p, t, tm));
        window.clearTimeout(collectLater.current);
        collectLater.current = window.setTimeout(collect, 1500);
      }
      void setThreeLayers(m, p, t, mods);
      applyTime(m, p, t, tm);
      if (driveMod.current) vehicleRef.current?.(driveMod.current.vehicleLook(t));
    };
    // A new module list on the same place and theme: the layers of the modules that go are hidden, those of the ones
    // that come shown again or added once (style-layers.ts reconcileModules), the windows, the Three chain and the
    // hour as after a rebuild.
    const modsNow = () => {
      if (!styleIn(m)) return;
      pendingModules.current?.();
      const { place: p, theme: t, modules: mods, effects: fx, outline: ol, labels: lb, variant: v, epoch: ep, storyFx: sf, opacity: op, time: tm } = latest.current;
      fixedGo();
      addEffects(m, p, t, fx, ol);
      if (reconcileModules(m, p, t, mods, v, ep)) moduleExtras(m, p, t, mods, lb, sf);
      else {
        if (perfOn()) console.info('step plan: the module layers were not drawn here, added again');
        addModules(m, p, t, mods, lb, v, ep, sf);
      }
      drawnWith.current = t;
      liveViewshed.current?.place();
      applyOpacity(m, t, mods, op, p);
      void setWindows(m, p, t, mods, firstLabel(m)).then(() => applyTime(m, p, t, tm));
      void setThreeLayers(m, p, t, mods);
      applyTime(m, p, t, tm);
      window.clearTimeout(collectLater.current);
      collectLater.current = window.setTimeout(collect, 1500);
    };
    // A step's own fx: the `od:` layers stay and take the new values in place (the plan made sure they are the same
    // layers); the effects whose look is fixed when added go and come back only when their inputs changed
    // (step-plan.ts FIXED_EFFECT_FX), the other effects and the module extras are set in place, the Three chain sets,
    // adds or takes away its own layers.
    const fxNow = () => {
      if (!styleIn(m)) return;
      const { place: p, theme: t, effects: fx, outline: ol, modules: mods, labels: lb, variant: v, epoch: ep, storyFx: sf, opacity: op, time: tm } = latest.current;
      fixedGo();
      addEffects(m, p, t, fx, ol);
      if (restyleModules(m, p, drawnWith.current ?? t, t, mods, v, ep) || reconcileModules(m, p, t, mods, v, ep)) moduleExtras(m, p, t, mods, lb, sf);
      else {
        if (perfOn()) console.info('step plan: the module layers were not drawn here, added again');
        addModules(m, p, t, mods, lb, v, ep, sf);
      }
      drawnWith.current = t;
      applyOpacity(m, t, mods, op, p);
      windowsOf.get(m)?.setLook(fxOf(t));
      homeGlobe?.refreshHomeLook(m, t);
      void setThreeLayers(m, p, t, mods);
      applyTime(m, p, t, tm);
      if (driveMod.current) vehicleRef.current?.(driveMod.current.vehicleLook(t));
    };
    // The camera crossed the theme's detail threshold (core/generalize.ts): the kept module layers take the generalized
    // values in place (no layer removed or added); the Three chain takes the look on its kept layers, the detail
    // families coming or going with it (their rule: nothing of them requested below the threshold).
    const wideNow = () => {
      if (!styleIn(m)) return;
      const { place: p, theme: t, modules: mods, labels: lb, variant: v, epoch: ep, storyFx: sf, opacity: op, time: tm } = latest.current;
      if (!restyleModules(m, p, drawnWith.current ?? t, t, mods, v, ep)) {
        if (reconcileModules(m, p, t, mods, v, ep)) moduleExtras(m, p, t, mods, lb, sf);
        else {
          if (perfOn()) console.info('step plan: the module layers were not drawn here, added again');
          addModules(m, p, t, mods, lb, v, ep, sf);
        }
      }
      drawnWith.current = t;
      applyOpacity(m, t, mods, op, p);
      windowsOf.get(m)?.setLook(fxOf(t));
      void setThreeLayers(m, p, t, mods);
      applyTime(m, p, t, tm);
    };
    // The illustrative rows shown or hidden on the kept trees layer (map/street-trees.ts: same key, a state)
    const rowsNow = () => {
      if (!styleIn(m)) return;
      const { place: p, theme: t, modules: mods } = latest.current;
      void setThreeLayers(m, p, t, mods);
    };
    pendingLook.current?.();
    pendingLook.current = runStepPlan(plan, rebuild, {
      styleIn: () => styleIn(m), onLoad: (fn) => onStyleLoad(m, fn), modulesChanged,
      drawn: () => (drawnWith.current ? drawnKeyOf(drawnWith.current) : null), wanted: () => drawnKeyOf(latest.current.theme),
      act: { modules: modulesNow, look: lookNow, mods: modsNow, fx: fxNow, wide: wideNow, rows: rowsNow },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys.place, keys.modules, keys.look, keys.fx, keys.wide, keys.rows, keys.od]);

  // The default relief switched (a story opened or closed, the start globe, the 2D map): the terrain set again with what
  // goes with it, in place (moduleExtras; the terrain itself only when it changed, map/ensure-terrain.ts).
  useEffect(() => {
    const m = map.current;
    if (!m || !styleIn(m)) return;
    const { place: p, theme: t, modules: mods, labels: lb, storyFx: sf } = latest.current;
    moduleExtras(m, p, t, mods, lb, sf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relief]);

  // The step's view (flat, tilted, 3D) after the modules are on; a story without one never loads the module.
  const sceneOn = useRef(false);
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded() || (!scene && !sceneOn.current)) return;
    sceneOn.current = !!scene;
    void import('./view-mode').then((x) => x.applyScene(m, scene, latest.current.place, latest.current.theme, latest.current.modules));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, moduleKey, theme.id, place.id]);

  // Epochs only change the filters of the layers that have them: no rebuild (the growth animation steps every 0.8 s).
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded()) return;
    applyEpoch(m, theme, modules, variant, epoch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epoch]);

  // Raster opacity and story effects can change without the modules changing.
  useEffect(() => {
    const m = map.current;
    if (!m || !styleIn(m)) return;
    applyOpacity(m, theme, modules, opacity, place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opacity]);
  const effectsKey = (effects ?? []).join(',');
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    return onStyleLoad(m, () => { const { place: p, theme: t, effects: fx, outline: ol } = latest.current; addEffects(m, p, t, fx, ol); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectsKey, outline]);

  // The start screen: the globe with the night lights and the pulsing cities, turning slowly.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let dispose: (() => void) | undefined;
    let gone = false;
    const apply = () => {
      if (home && !reducedMotion && !still) rig.current?.drift(1.2); else rig.current?.stop();
      // Off the start too: setHome also sets the city's own look back (its chunk loads then, after the first paint).
      void loadHomeGlobe().then((h) => { if (!gone) { dispose = h.setHome(m, theme, !!home, cities ?? [], reducedMotion, onPickCity); } });
    };
    const undo = onStyle(m, apply);
    return () => { gone = true; undo(); dispose?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, theme.id, still]);

  useGroundSky(map, latest, groundSky, reducedMotion);

  // The keys a theme names as states on its steps (fx.stateKeys: the dome, the sky, the seasons) reach the Three
  // layers in place, never a new look (map/step-plan.ts layoutFx leaves them out of every key)
  const stateKeys = ((theme.fx as { stateKeys?: string[] } | undefined)?.stateKeys) ?? [];
  const stateKey = JSON.stringify(stateKeys.map((k) => (theme.fx as Record<string, unknown> | undefined)?.[k]));
  const firstState = useRef(stateKey);
  useEffect(() => {
    if (firstState.current === stateKey) return;
    firstState.current = stateKey;
    const m = map.current;
    if (!m || !styleIn(m)) return;
    const { place: p, theme: t, modules: mods } = latest.current;
    void setThreeLayers(m, p, t, mods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);
  // Driving and flying: the vehicle, the chase camera, the streets and the ground (map/drive-controller.ts).
  // Registered once; the panel and the video export push each frame through the handle.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let off: (() => void) | null = null;
    let dead = false;
    void import('./drive-controller').then((d) => {
      if (dead) return;
      driveMod.current = d;
      off = d.attachDrive(m, { now: () => latest.current, collect: () => collect(), setVehicleLook: (f) => { vehicleRef.current = f; } });
    });
    return () => { dead = true; off?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A chart of neighbourhoods and the map light the same one (map/unit-focus.ts, loaded on the first such chart).
  useEffect(() => {
    const go = (fn: (x: typeof import('./unit-focus'), m: MLMap) => void) => { const m = map.current; if (m) void import('./unit-focus').then((x) => fn(x, m)); };
    const offChart = onUnitChart((shown) => go((x, m) => (shown ? void x.ensureUnits(m, latest.current.place, latest.current.theme.ui?.['accent-graphic'] ?? latest.current.theme.palette.accent) : x.dropUnits(m))));
    const offFocus = onUnitFocus((n) => go((x, m) => x.showUnit(m, n)));
    return () => { offChart(); offFocus(); };
  }, []);

  // Clicks that pick a view of a module (corridor: a crossing shows the homes that pass through it).
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const click = (ev: import('maplibre-gl').MapMouseEvent) => {
      if (!defaultClicksOn()) return; // A story that keeps the map's clicks to itself (core/map-clicks.ts)
      // A numbered callout lights its number in the text.
      const box: [[number, number], [number, number]] = [[ev.point.x - 6, ev.point.y - 6], [ev.point.x + 6, ev.point.y + 6]];
      const c = m.getLayer('fx:story-callout') ? m.queryRenderedFeatures(box, { layers: ['fx:story-callout'] }).find((f) => f.properties?.n) : undefined;
      if (c) { setMark(Number(c.properties.n)); return; }
      for (const mod of latest.current.modules) {
        if (!mod.pick) continue;
        // '*': any point on the map is a view (the live viewshed looks from where the click landed).
        if (mod.pick.layer === '*') { latest.current.onPick?.(mod.id, mod.pick.variant({ lng: ev.lngLat.lng, lat: ev.lngLat.lat })); continue; }
        const id = `od:${mod.pick.layer}`;
        if (!m.getLayer(id)) continue;
        const f = m.queryRenderedFeatures([[ev.point.x - 6, ev.point.y - 6], [ev.point.x + 6, ev.point.y + 6]], { layers: [id] })[0];
        // A click on empty map undoes only a view that a click made (not a view chosen with the buttons).
        if (f) latest.current.onPick?.(mod.id, mod.pick.variant(f.properties as Record<string, unknown>));
        else if (mod.pick.picked(latest.current.variant?.[mod.id])) latest.current.onPick?.(mod.id, undefined);
      }
    };
    m.on('click', click);
    return () => { m.off('click', click); };
  }, []);

  useLiveViewshed(map, latest, liveViewshed, viewshed, onViewshed, theme);

  useReveal(map, latest, revealLayer, reveal, place, theme);

  useSplats(map, latest, splats);
  useZoneDraw(map, place);
  // 16:58: the castle in Cheile Aiudului (fx.castel on the step), the low-poly model from its OSM footprint
  useCastelChei(map, modules.some((md) => md.id === 'trasee-tur') && !!(storyFx as { castel?: boolean } | undefined)?.castel, new URLSearchParams(location.search).get('lang') === 'ro' ? 'ro' : 'en');
  useTrails3D(map, place, theme.id, modules.some((md) => md.id === 'trasee-tur'), (storyFx as { trailZone?: string } | undefined)?.trailZone ?? '', (storyFx as { highlightTrails?: string[] } | undefined)?.highlightTrails ?? []);

  useGroundSpin(map, rig, latest, groundSky, reducedMotion, onGroundClick);

  useRide(map, rig, latest);

  // Beyond the orthophoto, haze instead of the bare base map.
  const hazeKey = modules.some((mod) => mod.id === 'ortofoto' || mod.id === 'satelit') ? 'on' : 'off';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => setOrthoHaze(m, latest.current.place, latest.current.theme, hazeKey === 'on');
    return onStyle(m, apply, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazeKey, theme.id, place.id]);

  useSkySpots(map, latest, onSkySpot, onCellPick);

  // The time machine: the moment and its earthquakes on the start globe.
  const momentKey = `${moment?.when?.getTime() ?? 'now'}:${moment?.quakes.length ?? 0}:${moment?.quakes[0]?.id ?? ''}`;
  useEffect(() => {
    const m = map.current;
    if (!m || !home || !moment) return;
    const apply = () => { void loadHomeGlobe().then((h) => h.setHomeMoment(m, theme, moment.when, moment.quakes)); };
    return onStyle(m, apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, momentKey, theme.id]);

  // GLOBAL-VIEW F5 (?global=1): a click on the bare globe (not on a city) is a point to study; nothing without the prop.
  const globePoint = useRef(onGlobePoint);
  globePoint.current = onGlobePoint;
  const wantsPoint = !!onGlobePoint;
  useEffect(() => {
    const m = map.current;
    if (!m || !home || !wantsPoint) return;
    const click = (e: import('maplibre-gl').MapMouseEvent) => {
      const layers = ['fx:home-cities', 'fx:home-labels'].filter((l) => !!m.getLayer(l));
      if (layers.length && m.queryRenderedFeatures(e.point, { layers }).length) return;   // a city: the globe's own pick handles it
      globePoint.current?.(e.lngLat.lng, e.lngLat.lat);
    };
    m.on('click', click);
    return () => { m.off('click', click); };
  }, [home, wantsPoint]);

  // GLOBAL-VIEW F3 (?global=1): the globe's extra layers; cleared when the parameter or the start globe goes away.
  const globalKey = globalLayers ? `${[...globalLayers.on].sort().join(',')}|${globalLayers.imageryDay}|${globalLayers.sats.map((s) => `${s.id}:${s.lat.toFixed(2)}:${s.lng.toFixed(2)}`).join(';')}|${globalLayers.wind.length}:${globalLayers.wind[0]?.speed ?? ''}|${globalLayers.aircraft.length}:${globalLayers.fires.length}:${globalLayers.air.length}:${globalLayers.ships.length}:${globalLayers.aircraft[0]?.lat ?? ''}:${globalLayers.ships[0]?.lat ?? ''}` : 'off';
  const globalDrawn = useRef(false);
  useEffect(() => {
    const m = map.current;
    // F6: a clip with a recorded snapshot draws the same layers off the start globe; nothing is loaded unless something was drawn.
    if (!m || (!home && !globalLayers && !globalDrawn.current)) return;
    const apply = () => { void import('./global-layers-map').then((g) => { if (!m.getStyle()) return; if (globalLayers) { globalDrawn.current = true; g.drawGlobal(m, globalLayers); } else { globalDrawn.current = false; g.clearGlobal(m); } }); };
    return onStyle(m, apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, globalKey, theme.id]);

  // Landmarks: icons drawn in the theme's colours, then the layer (per place and theme).
  useEffect(() => {
    const m = map.current;
    if (!m || !landmarks) return;
    let alive = true;
    const put = () => { void addLandmarkIcons(m, theme).then(() => { if (alive && m.getStyle()) { setLandmarks(m, place, theme, landmarks); if (latest.current.declutter) void import('./clip-declutter').then((x) => x.setDeclutter(m, latest.current.declutter)); } }); };
    const undo = onStyle(m, put);
    return () => { alive = false; undo(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmarks, theme.id, place.id]);

  // The clip's map without the places of interest (again after a theme's new style, and once the landmarks come).
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    // Loaded the first time a clip asks for it; after, the same call gives the layers back.
    // And the scene's quiet map (fx.clipMap, core/clip-map.ts), only while the clip plays.
    const apply = () => { if (m.getStyle() && (declutter || declutterLoaded)) void Promise.all([import('./clip-declutter'), import('../core/clip-map')]).then(([x, cm]) => { declutterLoaded = true; if (!m.getStyle()) return; x.setDeclutter(m, latest.current.declutter); x.quietMap(m, latest.current.declutter ? fxOf(theme).clipMap : null, cm.scaleOpacity); }); };
    const undo = onStyle(m, apply, true);
    return () => { undo(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [declutter, landmarks, theme.id, place.id, modules, JSON.stringify(fxOf(theme).clipMap)]);

  // The story marks follow the step.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded()) return;
    setStoryFx(m, place, theme, storyFx);
    setMark(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyFx]);

  // A number lit in the text rings its callout (map/mark-focus.ts, loaded on the first one).
  useEffect(() => onMark((n) => { const m = map.current; if (m && (n || m.getLayer('fx:story-mark'))) void import('./mark-focus').then((x) => x.showMark(m, n, latest.current.theme.ui?.['accent-graphic'] ?? latest.current.theme.palette.accent)); }), []);

  // The neighbourhood labels follow the inspected layer.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded()) return;
    setSubunitLabels(m, place, theme, labels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labels]);

  // Projection: the globe for the days that look at the whole Earth.
  useEffect(() => {
    const m = map.current;
    if (!m || !m.isStyleLoaded()) return;
    m.setProjection({ type: projection === 'globe' ? 'globe' : 'mercator' });
  }, [projection]);

  // Time change: the sun moves, and with it the light, the sky and the street lights.
  useEffect(() => {
    const m = map.current;
    if (m && m.isStyleLoaded()) applyTime(m, place, theme, time);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time, place.id, theme.id]);

  useCamera(map, rig, latest, go, follow, drift, reducedMotion, place, theme);
  useScaleFigure(map, fxOf(theme).figure, fxOf(theme).figure.color || theme.ui?.['accent-graphic'] || theme.palette.accent, storyFx);
  useDimensions(map, dimensionsOf(fxOf(theme)), place.id, storyFx);
  useWatercolourMap(map, place);

  return <div ref={container} className="map" role="region" aria-label={label} />;
}
