// The map side of the video export: the map driven frame by frame at an exact canvas size, a camera and a
// clock per frame, each frame read once every tile of it has arrived; the split export's second passes. Made
// by MapView for its map; the export dialog only sees the interface.
import { mapSizeOf, projectPrism, projectShare } from './project-share';
import { fitCamLimits } from '../core/eye-cam';
import type { Map as MLMap } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';
import type { RevealLayer } from '../three/reveal-layer';
import { applyEpoch, applyTime, freezeFades, zeroFades } from './style-layers';
import { exportBegins, exportEnds } from './quality';
import { syncMarch } from './route-ribbon';
import { threeLayersReady } from './three-layers';
import { TREE_HOLD_S, treesReadyFor } from './trees-ready';
import { GROUND_WAIT_S, groundsReady, groundsRefresh, waitGrounds } from '../three/terrain-ground';
import { whenStyleReady } from './style-ready';
import { featureProps } from './feature-props';
import { flyOutLook, restoreFlyOut } from './fly-out-look';
import { clearCountryBorder } from './country-border';
import { setClipReveal } from '../core/clip-reveal';
import { alsoLoading } from './settle-wait';
import { paintReader } from './paint-read';

export interface MapExporter {
  begin: (width: number, height: number) => Promise<void>;
  /** Moves the map, waits for its tiles and draws; resolves with the sources still missing after the wait (none = []). */
  /** `before`: called once the frame's camera is set, before it is drawn (the cards' label blocks). */
  frame: (cam: [number, number, number, number, number, number?], clock: string | undefined, draw: (canvas: HTMLCanvasElement) => void, year?: number, pad?: { top: number; bottom: number; left: number; right: number }, before?: (m: MLMap) => void) => Promise<string[]>;
  /** The ending's fly-out: the globe projection on for it; the view's own projection and padding come back at `end`. */
  globe: () => void;
  /** Draws the map again without moving it (the animated effects advance with the export's clock). */
  redraw: (draw: (canvas: HTMLCanvasElement) => void) => Promise<void>;
  /** Draws the same frame with the data alone in `color` (the split export's raw half), then the look returns. */
  raw: (color: string, draw: (canvas: HTMLCanvasElement) => void) => Promise<void>;
  /** Draws the same frame with the layers cut at `year`, then puts the frame's own epoch back. */
  before: (year: number, draw: (canvas: HTMLCanvasElement) => void) => Promise<void>;
  /** Draws the same place flat (no tilt, no extrusions, no 3D layers), then the frame's camera returns. */
  flat: (draw: (canvas: HTMLCanvasElement) => void) => Promise<void>;
  end: () => void;
  /** Wait for the map to settle after a change of place, theme or layers (at most 20 s). */
  idle: () => Promise<void>;
  /** A layer's paint property as the map draws it now (undefined without the layer): the clip legend's swatches. */
  paint: (layerId: string, prop: string) => unknown;
  /** A mapped feature's attributes from the loaded tiles (the clip's feature cartouche); null until it is in. */
  feature: (layerId: string, id: string) => Record<string, unknown> | null;
  project: (p: [number, number]) => [number, number] | null;
  projectPrism: (p: [number, number], hMetres: number) => { base: [number, number]; top: [number, number] } | null;
  mapSize: () => [number, number];
}

/** What the exporter needs from MapView: stop the camera's drift, the reveal layer, the view as it is now, and the
 *  epoch the export has cut the layers at (shared with MapView). */
export interface ExporterDeps {
  stopRig: () => void;
  reveal: () => RevealLayer | null;
  now: () => { place: Place; theme: Theme; modules: OdModule[]; variant?: Record<string, string>; epoch?: number; time?: string };
  epoch: { current: number | undefined };
}

/** Seconds the export waits for the map to draw one frame before it fails the clip (an error in a layer's
 *  render, or a callback that threw, left the frame's promise waiting for an hour). */
export const DRAW_TIMEOUT = 20;
/** The export's message when the map's WebGL context is lost mid-clip (the GPU's memory, or too many contexts open). */
export const LOST = 'the map\'s WebGL context was lost (GPU memory or too many WebGL contexts): close other tabs or apps using the GPU, and export one format per run';

/** One frame drawn and read in its own render event (the drawing buffer is readable only there): rejects when the read
 *  throws, or when no frame comes within `seconds`, so the export stops with the cause instead of waiting. */
export function drawOnceOf(m: Pick<MLMap, 'once' | 'off' | 'triggerRepaint' | 'getCanvas'>, draw: (canvas: HTMLCanvasElement) => void, seconds = DRAW_TIMEOUT, before: () => void = () => {}, lost: () => boolean = () => false) {
  return new Promise<void>((resolve, reject) => {
    // A lost WebGL context draws nothing more: the clip fails at once, saying so.
    if (lost()) { reject(new Error(LOST)); return; }
    before();
    const onRender = () => { window.clearTimeout(late); try { draw(m.getCanvas()); resolve(); } catch (e) { reject(e); } };
    const late = window.setTimeout(() => { m.off('render', onRender); reject(new Error(lost() ? LOST : `the map drew no frame in ${seconds} s (a layer's render failing? see the page errors)`)); }, seconds * 1000);
    m.once('render', onRender);
    m.triggerRepaint();
  });
}

/** Seconds a frame waits for its tiles; and, once a source has kept a frame waiting that long, for that source. */
export const SETTLE_WAIT = 15, STUCK_WAIT = 0.5, POLL_MS = 50;
type SettleMap = Pick<MLMap, 'getStyle' | 'isSourceLoaded' | 'isMoving' | 'on' | 'triggerRepaint'> & Partial<Pick<MLMap, 'off'>>;

/** One frame's wait for its tiles: until every source is loaded and the camera still, at most SETTLE_WAIT s; a source in
 *  `stuck` (it kept an earlier frame waiting the whole time) is waited for STUCK_WAIT s only. Resolves with the sources
 *  still loading (the frame's incomplete ones); a source that kept this frame waiting joins `stuck`, one that loaded
 *  leaves it. Says in the console what it waited for, when it gave up. */
export function settleOf(m: SettleMap, stuck: Set<string>): Promise<string[]> {
  return new Promise<string[]>((resolve) => {
    const t0 = Date.now();
    // And the custom layers that load their own tiles (map/settle-wait.ts: the 3D Tiles point cloud).
    const loading = () => [...Object.keys(m.getStyle()?.sources ?? {}).filter((id) => { try { return !m.isSourceLoaded(id); } catch { return false; } }), ...alsoLoading(m)];
    let ended = false;
    const end = (missing: string[], timedOut: boolean) => {
      if (ended) return;
      ended = true;
      window.clearTimeout(cap); window.clearInterval(poll); m.off?.('render', check);
      for (const id of [...stuck]) if (!missing.includes(id)) stuck.delete(id);
      if (timedOut) {
        for (const id of missing) stuck.add(id);
        // A 3D Tiles layer that never finished is an error on the console, not a silent incomplete frame
        const tiles = missing.filter((id) => id.startsWith('tiles3d:'));
        if (tiles.length) console.error(`export: INCOMPLETE FRAME, the 3D tiles were still loading after ${SETTLE_WAIT} s (${tiles.join(', ')})`);
        console.info(`export: a frame waited ${((Date.now() - t0) / 1000).toFixed(1)} s for ${missing.length ? missing.join(', ') : 'nothing loading'}${m.isMoving() ? ' (the camera still moving)' : ''}; it goes on`);
      }
      resolve(missing);
    };
    const check = () => {
      if (ended) return;
      // A 3D Tiles layer is never cut to the short wait of a stuck source; every frame waits for its tiles up to
      // SETTLE_WAIT
      const missing = loading(), waiting = missing.filter((id) => !stuck.has(id) || id.startsWith('tiles3d:'));
      if (!waiting.length && !m.isMoving() && (!missing.length || Date.now() - t0 >= STUCK_WAIT * 1000)) end(missing, missing.length > 0);
    };
    // The tiles finished between two renders and no
    // render came after, so a check on 'render' only never saw it. Checked on every render and every POLL_MS too.
    const cap = window.setTimeout(() => end(loading(), true), SETTLE_WAIT * 1000);
    const poll = window.setInterval(check, POLL_MS);
    m.on('render', check);
    m.triggerRepaint();
  });
}

export function makeExporter(m: MLMap, deps: ExporterDeps): MapExporter {
  let saved: { css: string; ratio: number; fades: () => void } | null = null;
  let unGlobe: { projection: ReturnType<MLMap['getProjection']>; padding: ReturnType<MLMap['getPadding']>; minZoom: number; terrain: ReturnType<MLMap['getTerrain']> } | null = null;
  // Waits for every tile; after 15 s it gives up (a tile that never comes does not stop the clip) and names the
  // sources still loading, so the export can say which frames are incomplete.: a source that kept a frame waiting
  // the 15 s gets STUCK_WAIT s on the next frames.
  const stuck = new Set<string>();
  const settle = () => settleOf(m, stuck);
  // A frame whose objects in view still had no terrain ground after GROUND_WAIT_S; the next frames wait
  // STUCK_WAIT s for them, until one frame has them all.
  let groundStuck = false;
  // The layers the fly-out hid below FLYOUT_BARE_Z (map/fly-out-look.ts), back at the end.
  const flyHidden = new Map<string, string>();
  // Every 30 frames, where the frames' time went (tiles, drawing), in the console.
  const spent = { n: 0, tiles: 0, draw: 0 };
  // The drawing buffer is readable only in the render event of the frame that drew it: ask for one, read it there.
  // The map's context lost during the export fails the clip at once. Only once the export has begun on this
  // map: in development React mounts the map twice and removes the first (MapLibre then loses its context on purpose).
  let lost = false;
  m.getCanvas().addEventListener('webglcontextlost', () => { if (!saved) return; lost = true; console.error(`export: ${LOST}`); });
  m.getCanvas().addEventListener('webglcontextrestored', () => { lost = false; });
  const drawOnce = (draw: (canvas: HTMLCanvasElement) => void) => drawOnceOf(m, draw, DRAW_TIMEOUT, () => syncMarch(m), () => lost);
  return {
    begin: async (w, h) => {
      deps.stopRig();
      const box = m.getContainer();
      saved = { css: box.style.cssText, ratio: m.getPixelRatio(), fades: freezeFades(m) };
      exportBegins(m);
      box.style.cssText = `position: fixed; left: 0; top: 0; width: ${w}px; height: ${h}px; z-index: 0;`;
      m.setPixelRatio(1);
      m.resize();
      await settle();
    },
    frame: async (cam, clock, draw, year, pad, before) => {
      // A step of a tour may have swapped the style (new raster layers come with their own fades).
      zeroFades(m);
      // A reveal frame (M3): the counter's year to the rising buildings, and the flat layers cut at the last epoch passed.
      // Only Play (ClipPreview) published the clip's year, and the
      // reveal layer exists only while a year is shown; the export publishes it too and waits for the layer once.
      setClipReveal(year ?? null);
      if (year !== undefined) {
        for (let i = 0; i < 100 && !deps.reveal(); i++) await new Promise((r) => setTimeout(r, 50));
        deps.reveal()?.setYear(year);
        const mod = deps.now().modules.find((x) => x.epochs);
        const passed = mod?.epochs ? [...mod.epochs.values].filter((v) => v <= year).pop() : undefined;
        if (mod && passed !== undefined && passed !== deps.epoch.current) { deps.epoch.current = passed; applyEpoch(m, deps.now().theme, deps.now().modules, deps.now().variant, passed); }
      }
      // A drive frame brings the camera's ground (N6): the centre's elevation is set, not clamped to the terrain.
      fitCamLimits(m, cam as unknown as number[]);
      if (m.getCenterClampedToGround() === (cam[5] !== undefined)) m.setCenterClampedToGround(cam[5] === undefined);
      m.jumpTo({ center: [cam[0], cam[1]], zoom: cam[2], bearing: cam[3], pitch: cam[4], elevation: cam[5], ...(pad ? { padding: pad } : {}) });
      // The fly-out does not set the scene's time
      // again each frame, as Play does not; that put the theme's fog back on the globe every frame.
      if (clock && !unGlobe) applyTime(m, deps.now().place, deps.now().theme, clock);
      if (unGlobe) flyOutLook(m, flyHidden);
      before?.(m);
      syncMarch(m);
      const t0 = performance.now();
      const missing = await settle();
      // The objects standing on the terrain (scene trees, petals) read their ground for this view before the
      // frame is drawn, the terrain's tiles being in now; none drawn at 0 under the relief, none popping in later.
      const grounded = await waitGrounds(m, () => m.triggerRepaint(), groundStuck ? STUCK_WAIT : GROUND_WAIT_S);
      if (!grounded && !groundStuck) console.info('export: a frame goes on with objects in view whose terrain ground is not known yet (they are not drawn)');
      groundStuck = !grounded;
      const t1 = performance.now();
      await drawOnce(draw);
      // A slow frame says where its time went (scripts/clips.mjs prints the "export:" lines).
      const t2 = performance.now();
      spent.n++; spent.tiles += t1 - t0; spent.draw += t2 - t1;
      if (spent.n % 30 === 0) { console.info(`export: frames ${spent.n - 29}-${spent.n}: ${Math.round((spent.tiles + spent.draw) / 30)} ms a frame on the map (tiles ${Math.round(spent.tiles / 30)}, drawing ${Math.round(spent.draw / 30)})${stuck.size ? `; not waited for: ${[...stuck].join(', ')}` : ''}`); spent.tiles = 0; spent.draw = 0; }
      if (t2 - t0 > 3000) console.info(`export: a slow frame, ${Math.round(t2 - t0)} ms: tiles ${Math.round(t1 - t0)} ms, drawing ${Math.round(t2 - t1)} ms${missing.length ? `, still loading: ${missing.join(', ')}` : ''}`);
      return missing;
    },
    redraw: drawOnce,
    globe: () => {
      if (unGlobe) return;
      unGlobe = { projection: m.getProjection() ?? { type: 'mercator' }, padding: m.getPadding(), minZoom: m.getMinZoom(), terrain: m.getTerrain() };
      if (unGlobe.projection.type !== 'globe') whenStyleReady(m, () => m.setProjection({ type: 'globe' }));
      // A small frame lands under zoom 0 (the globe as wide as the end card's).
      m.setMinZoom(-2);
      // The relief's terrain off for the move (unseen at the globe's scale; with it MapLibre moves the globe's centre).
      if (unGlobe.terrain) m.setTerrain(null);
    },
    raw: async (color, draw) => {
      const { rawLook } = await import('./raw-look');
      rawLook(m, color);
      await drawOnce(draw);
      rawLook(m, null);
    },
    before: async (year, draw) => {
      const { theme: t, modules: mods, variant: v, epoch: now } = deps.now();
      applyEpoch(m, t, mods, v, year);
      await drawOnce(draw);
      applyEpoch(m, t, mods, v, deps.epoch.current ?? now);
    },
    flat: async (draw) => {
      const pitch = m.getPitch();
      // The layer order lists the custom (Three.js) layers too, which the style's layer list leaves out.
      const hidden = m.getLayersOrder().filter((id) => { const t = m.getLayer(id)?.type; return (t === 'fill-extrusion' || t === 'custom') && m.getLayoutProperty(id, 'visibility') !== 'none'; });
      for (const id of hidden) m.setLayoutProperty(id, 'visibility', 'none');
      const terrain = m.getTerrain();
      if (terrain) m.setTerrain(null);
      m.jumpTo({ pitch: 0 });
      await settle();
      await drawOnce(draw);
      for (const id of hidden) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible');
      if (terrain) m.setTerrain(terrain);
      m.jumpTo({ pitch });
      await settle();
    },
    // The step's Three layers first (their imports and data), then the map: its idle, or no tile left in flight
    // (with traffic, flags or bloom on the map never goes idle, and every step waited the full 20 s).
    paint: paintReader(m),
    feature: (layerId, id) => featureProps(m, layerId, id),
    project: (p) => projectShare(m, p),
    projectPrism: (p, hm) => projectPrism(m, p, hm),
    mapSize: () => mapSizeOf(m),
    idle: async () => {
      await threeLayersReady(m);
      await new Promise<void>((resolve) => {
        let poll = 0, ended = false;
        const finish = () => { if (ended) return; ended = true; window.clearTimeout(done); window.clearInterval(poll); m.off('idle', finish); resolve(); };
        const done = window.setTimeout(finish, 20000);
        m.once('idle', finish);
        poll = window.setInterval(() => { if (m.loaded() && m.areTilesLoaded()) { window.clearInterval(poll); m.once('render', finish); m.triggerRepaint(); } }, 250);
        m.triggerRepaint();
      });
      // The step's procedural trees on the ground too (their terrain tiles in), TREE_HOLD_S at most.
      const fx = deps.now().theme.fx as Record<string, unknown> | undefined, t0 = performance.now();
      // And the scene trees' and the petals' grounds for the step's first view.
      groundsRefresh(m);
      while (!(treesReadyFor(fx) && groundsReady(m)) && performance.now() - t0 < TREE_HOLD_S * 1000) { m.triggerRepaint(); await new Promise((r) => window.setTimeout(r, 50)); }
    },
    end: () => {
      setClipReveal(null);
      if (!m.getCenterClampedToGround()) m.setCenterClampedToGround(true);
      restoreFlyOut(m, flyHidden);
      clearCountryBorder(m);
      if (unGlobe) { const was = unGlobe; whenStyleReady(m, () => { m.setProjection(was.projection); m.setPadding(was.padding); m.setMinZoom(was.minZoom); if (was.terrain) m.setTerrain(was.terrain); }); unGlobe = null; }
      exportEnds(m);
      if (!saved) return;
      m.getContainer().style.cssText = saved.css;
      m.setPixelRatio(saved.ratio);
      saved.fades();
      m.resize();
      applyTime(m, deps.now().place, deps.now().theme, deps.now().time);
      saved = null;
    },
  };
}
