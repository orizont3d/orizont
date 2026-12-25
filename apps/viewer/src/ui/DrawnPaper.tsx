// Drawn paper over the live map: a sheet the size of the map on which the view's city draws itself: the streets,
// water and buildings read once the view's tiles are in, then ink, settling, washes, drying (the final drawing with
// reduced motion or without WebGL2). Time stands still while the tab is hidden. The drawing follows the map: while
// it moves, moved, scaled and turned as two points of the ground move; once it stops, read again for the new view
// (the clock goes on, nothing restarts). The export draws the same into its frames.
import { useEffect, useRef } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { drawnLength, revealFront, windowRevealAt, type DrawnLook } from '../core/drawn-reveal';
import { fibreTile } from './torn-paper-draw';
import { drawDrawnPaper } from './drawn-paper-draw';
import { drawnSourcesReady, DRAWN_TREES, setDrawnSources } from '../map/drawn-scene';
import type { Place } from '../core/types';
import { canvasDpr } from '../core/pixel-budget';

interface Props { look: DrawnLook; paper: string; reducedMotion: boolean; map: MLMap | null; placeId: string; /** The place, for the look's own sources (a sheet's strokes, marks, houses; today's trees); the earlier drawings this look reads, baked first (the kept 1955 for the window). */ place?: Place; backfill?: { look: DrawnLook; keep: string | null; previous: boolean }[]; /** The place's tree tiles (mapped, canopy model), when it has them. */ trees?: { mapped?: string; canopy?: string }; /** The sheet window's circle on the map's screen, when the look draws inside it. */ window?: () => { x: number; y: number; r: number } | null }

// A look's finished drawing kept under its name (look.keep) when the look changes, shown inside a later
// look's window (look.windowFrom); the app's own small cache, let go when the paper leaves for good.
const kept = new Map<string, { art: { render: (t: number) => CanvasImageSource; dispose: () => void }; size: [number, number] }>();

export function DrawnPaper({ look, paper, reducedMotion, map, placeId, place, backfill, trees, window: windowOf }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  // The window getter read through a ref: a new function on every render must not restart the drawing.
  const windowRef = useRef(windowOf);
  useEffect(() => { windowRef.current = windowOf; });
  // The look and the backfill compared by VALUE: a new object on every render of the app restarted this effect every
  // few hundred ms, before the paper ever read the view (the sheet stayed blank in Story).
  const lookKey = JSON.stringify(look), backfillKey = JSON.stringify(backfill ?? null);
  useEffect(() => {
    const c = ref.current;
    if (/[?&]perf=1/.test(window.location.search)) console.info(`[od] story paper effect: canvas ${!!c}, map ${!!map}, place ${!!place}, enabled ${look.enabled}, strokes ${look.strokesFrom || '-'}`);
    if (!c) return;
    const fibres = fibreTile(256, 7);
    let raf = 0, poll = 0, again = 0, gone = false, looping = false;
    let t = 0, last = performance.now();
    let art: { render: (t: number) => CanvasImageSource; dispose: () => void } | null = null;
    // Two ground points at the read and where they were on the screen; the drawing is moved by how they move since.
    let anchors: { ll: [number, number][]; px: [number, number][] } | null = null;
    const follow = (): DOMMatrix | null => {
      if (!anchors || !map) return null;
      const [o1, o2] = anchors.px;
      const p1 = map.project(anchors.ll[0]), p2 = map.project(anchors.ll[1]);
      const vo = [o2[0] - o1[0], o2[1] - o1[1]], vp = [p2.x - p1.x, p2.y - p1.y];
      const s = Math.hypot(vp[0], vp[1]) / Math.max(1e-6, Math.hypot(vo[0], vo[1]));
      const rot = Math.atan2(vp[1], vp[0]) - Math.atan2(vo[1], vo[0]);
      if (!Number.isFinite(s) || !Number.isFinite(rot)) return null;
      return new DOMMatrix().translate(p1.x, p1.y).rotate((rot * 180) / Math.PI).scale(s).translate(-o1[0], -o1[1]);
    };
    const frame = () => {
      const now = performance.now();
      if (!document.hidden) t += Math.min(0.1, (now - last) / 1000); // pause while hidden; no jump on return
      last = now;
      const w = c.clientWidth, h = c.clientHeight, dpr = canvasDpr(w, h);
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const wn = look.window ? windowRef.current?.() : null;
      const inner = look.windowFrom ? kept.get(look.windowFrom) : undefined;
      const fr = revealFront(look, reducedMotion ? Infinity : t, w, h);
      drawDrawnPaper(g, w, h, look, paper, fibres, art ? art.render(reducedMotion ? Infinity : t) : null, art ? follow() : null, undefined, wn ? { ...wn, reveal: windowRevealAt(look, reducedMotion ? Infinity : t), inner: inner ? inner.art.render(Infinity) : null, innerAt: art ? follow() : null, innerSize: inner?.size } : null, null, fr === null ? null : { x: w * look.cx, y: h * look.cy, r: fr });
      looping = !reducedMotion && (!art || t < drawnLength(look));
      if (looping) raf = requestAnimationFrame(frame);
    };
    try { frame(); } catch (e) { if (/[?&]perf=1/.test(window.location.search)) console.info(`[od] story paper first frame threw: ${String(e).slice(0, 160)}`); }
    // The trees: their tiles as hidden sources (an invisible layer each, so the tiles load), removed on leaving. Added
    // again whenever missing (the style not ready yet, or replaced by a theme change), before each read of the view.
    const added = new Set<string>();
    const ensureTrees = (): boolean => {
      let fresh = false;
      if (!map || !map.isStyleLoaded()) return false;
      for (const [key, url] of [[DRAWN_TREES.mapped, trees?.mapped], [DRAWN_TREES.canopy, trees?.canopy]] as const) {
        if (!url || map.getSource(key)) continue;
        try {
          map.addSource(key, { type: 'vector', url });
          map.addLayer({ id: key, type: 'circle', source: key, 'source-layer': 'trees', minzoom: 13, paint: { 'circle-opacity': 0, 'circle-radius': 1 } });
          added.add(key); fresh = true;
        } catch { /* the style is changing: tried again at the next read */ }
      }
      return fresh;
    };
    const bake = () => void Promise.all([import('../map/drawn-scene'), import('../core/drawn-reveal'), import('./drawn-reveal-gl')]).then(([scene, timing, gl]) => {
      if (gone || !map) return;
      // The earlier drawings this look reads (the window's), baked first from the same view, under their names.
      for (const b of backfill ?? []) {
        // Only from sources that are in: a drawing baked blank must never be kept under the name (the window would stay empty).
        if (!b.keep || kept.has(b.keep) || !scene.drawnSourcesReady(map, placeId, b.look)) continue;
        const inp = scene.drawnInputOf(map, placeId, scene.drawnCapOf(b.look), scene.drawnFromOf(b.look));
        kept.set(b.keep, { art: new gl.DrawnReveal(timing.timeScene(inp, inp.w * b.look.cx, inp.h * b.look.cy, b.look), b.look, gl.drawnScale(inp.w, inp.h, devicePixelRatio || 1)), size: [inp.w, inp.h] });
      }
      const input = scene.drawnInputOf(map, placeId, scene.drawnCapOf(look), scene.drawnFromOf(look));
      if (/[?&]perf=1/.test(window.location.search)) console.info(`[od] story paper read: ${input.roads.length} lines, ${input.buildings.length} buildings, ${input.trees?.length ?? 0} trees, ${input.fields?.length ?? 0} fields; strokes ${look.strokesFrom || '-'}, marks ${look.marksFrom || '-'}, houses ${look.buildingsFrom || '-'}; sources ${scene.drawnSourcesReady(map, placeId, look) ? 'in' : 'NOT in'}; kept ${[...kept.keys()].join(',') || '-'}`);
      const timed = timing.timeScene(input, input.w * look.cx, input.h * look.cy, look);
      const first = !art;
      if (art && look.keep) kept.set(look.keep, { art, size: [input.w, input.h] }); else art?.dispose();
      art = new gl.DrawnReveal(timed, look, gl.drawnScale(input.w, input.h, devicePixelRatio || 1));
      const px: [number, number][] = [[input.w * 0.4, input.h * 0.6], [input.w * 0.6, input.h * 0.6]];
      anchors = { px, ll: px.map((p) => { const l = map.unproject(p); return [l.lng, l.lat] as [number, number]; }) };
      if (first) t = 0; // the drawing starts when it is ready; a re-read goes on where it was
      cancelAnimationFrame(raf); frame();
    });
    // 'idle' never comes while an animated layer repaints every frame: wait for the tiles instead, at most 6 s.
    const sourcesIn = () => !!map && drawnSourcesReady(map, placeId, look) && (backfill ?? []).every((b) => !b.keep || kept.has(b.keep) || drawnSourcesReady(map, placeId, b.look));
    // Read when the tiles and the look's sources are in; after 10 s read anyway (the paper is not left blank), and keep
    // asking every 2 s until the sources are in, then read again (the clock goes on where it was).
    let waitLog = 0;
    const wait = (since: number) => { try { waitBody(since); } catch (e) { if (/[?&]perf=1/.test(window.location.search)) console.info(`[od] story paper wait threw: ${String(e).slice(0, 200)}`); } };
    const waitBody = (since: number) => { clearTimeout(poll); if (gone) { return; } if (map && place) { try { setDrawnSources(map, place, look); } catch (e) { if (/[?&]perf=1/.test(window.location.search)) console.info(`[od] story paper sources: ${String(e).slice(0, 120)}`); } } const fresh = ensureTrees(); const ready = !fresh && !!map?.areTilesLoaded() && sourcesIn();
      if (/[?&]perf=1/.test(window.location.search) && performance.now() - waitLog > 2000) { waitLog = performance.now(); console.info(`[od] story paper waiting ${((performance.now() - since) / 1000).toFixed(1)}s: map ${!!map}, place ${!!place}, style ${!!map?.getStyle()}, fresh ${fresh}, tiles ${!!map?.areTilesLoaded()}, sources ${sourcesIn()}`); } if (ready || performance.now() - since > 10000) { bake(); if (!ready) poll = window.setTimeout(() => wait(performance.now()), 2000); } else { poll = window.setTimeout(() => { wait(since); }, 250); } };
    // The map's own events call the wait too (a headless page's timer chain stops; a source arriving is the moment to read).
    const since0 = performance.now();
    const onData = () => { if (!gone && !art) wait(since0); };
    map?.on('sourcedata', onData); map?.on('idle', onData);
    if (map) wait(since0);
    // Following the map: a frame on every move; a fresh read of the view 0.4 s after it stops.
    const onMove = () => { if (!looping) { cancelAnimationFrame(raf); frame(); } };
    const onEnd = () => { clearTimeout(again); again = window.setTimeout(() => { if (!gone && art) wait(performance.now()); }, 400); };
    map?.on('move', onMove); map?.on('moveend', onEnd);
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); frame(); });
    ro.observe(c);
    return () => { if (/[?&]perf=1/.test(window.location.search)) console.info('[od] story paper cleanup'); gone = true; for (const k of added) { try { if (map?.getLayer(k)) map.removeLayer(k); if (map?.getSource(k)) map.removeSource(k); } catch { /* gone with the style */ } } map?.off('move', onMove); map?.off('moveend', onEnd); map?.off('sourcedata', onData); map?.off('idle', onData); cancelAnimationFrame(raf); clearTimeout(poll); clearTimeout(again); ro.disconnect(); if (art && look.keep) { const sz = anchors ? [c.clientWidth, c.clientHeight] as [number, number] : [c.clientWidth, c.clientHeight] as [number, number]; kept.set(look.keep, { art, size: sz }); } else art?.dispose(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookKey, backfillKey, paper, reducedMotion, map, placeId, place?.id, trees?.mapped, trees?.canopy]);
  return <canvas ref={ref} className="torn-paper drawn-paper" aria-hidden="true" />;
}
