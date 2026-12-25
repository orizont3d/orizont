// The leg to the next stop drawing itself after a round's reveal (the walking map's "walked" line: the sea teal,
// solid, over the dashed route), on the clip's clock from core/quiz-clip.ts.
import type { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import { legLine, onQuizMap, type QuizFrame } from '../core/quiz-clip';
import { cumulative, pointAlong } from '../core/walk-geo';
import { figureLayer, onGround, setFigure } from './figures';
import { setAskPop } from './ask-pop';
import { maquettesOf } from './three-layers/maquettes';

const SRC = 'od-quiz-walked', LAYER = 'fx:quiz-walked', HI = 'od-quiz-hi', HI_L = 'fx:quiz-hi', ME = 'od-quiz-me';
const STEPS = 'od-quiz-steps', STEPS_L = 'fx:quiz-steps', FOOT = (side: 'l' | 'r') => `od-foot-${side}`;
const RING = 'od-quiz-ring', RING_L = 'fx:quiz-ring', RING_P = 'fx:quiz-ring-pulse';
const ME_ACC = 'fx:quiz-me-acc', ME_CONE = 'fx:quiz-me-cone', ME_DOT = 'fx:quiz-me-dot', CONE = 'od-quiz-cone';
/** The walking map's position dot (its styles.css .me__dot / .me__cone): blue #1f6fe5, a white rim, a soft halo, the heading cone. */
const ME_BLUE = '#1f6fe5';
/** The ring at the building: cyan, its radius in metres (else the stop's own, the base inside it). */
export const RING_COLOUR = '#22d3ee', RING_M = 40;
/** The footprints' colour, stride and offset from the line (m);
 *  stylised and larger than life so they read at the walk's zoom (a real 30 cm print is 1 or 2 px there). */
export const STEP_COLOUR = '#e2603c', STRIDE_M = 3, STEP_SIDE_M = 0.6;
/** The whole route as light grey prints, each turning cyan once walked. */
export const STEP_AHEAD = '#8a9099', STEP_WALKED = '#22d3ee';
/** The walker at the route's moving end, life size (1.75 m,
 *  seen from his own eye level), in the walking map's ink; it strides while walking, stands at a stop. */
/** Life size, on the walk and at the stops. */
export const WALKER_SCALE = 1, WALKER_COLOUR = '#0f2a3a';
export const GUAM = { ink: '#0f2a3a', sea: '#0e7c86', sand: '#f4ead8', coral: '#e2603c', paper: '#fffdf8', line: '#d9d2c3' };
const empty = { type: 'FeatureCollection', features: [] } as const;

/** Compass bearing from `a` to `b`, degrees (the walking map's geo.js bearing). */
export function bearingOf(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r);
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}

export function wireQuiz(m: MLMap) {
  // The route's layers (its casing, the dashed line, the
  // walked line, the ring) go under the first 3D building layer, so the buildings hide them as they hide a street; the
  // dot and the stops stay on top (the walking map's). Checked again whenever the style's layer list changes.
  const ROUTE = ['fx:story-leg-casing', 'fx:story-leg', 'fx:story-leg-done', 'od-x', LAYER, RING_L, RING_P, STEPS_L].filter((id) => id !== 'od-x');
  // the buildings' own layers (not every 3D layer: the street surface is one), the first of them the line to stay under
  const BUILDINGS = /^(od:cladiri-3d|three:volumes|three:roofs|three:maquettes|three:windows)$/;
  // The streets' layers too (fx:street:*, the 3D street surface)
  // the ground's own 3D layers too (the prints hidden over the street and the park): the street surface,
  // the grass and the park's mask, under the prints
  const isStreet = (id: string) => id.startsWith('fx:street:') || id === 'three:street-surface' || id === 'three:grass' || id === 'three:park-mask';
  // every frame: the layers' order (getLayersOrder, cheap); anything of the route or the streets above the first
  // building layer goes under it (a step's look may add them back on top at any time)
  const order = () => {
    const ids = m.getLayersOrder();
    const fi = ids.findIndex((id) => BUILDINGS.test(id));
    if (fi < 0) return;
    const first = ids[fi];
    // the streets under the buildings, then the route just under the buildings (above every street layer)
    const streetsLate = ids.slice(fi + 1).filter(isStreet);
    for (const id of streetsLate) m.moveLayer(id, first);
    const now = m.getLayersOrder(), f2 = now.indexOf(first);
    const lastStreet = Math.max(-1, ...now.slice(0, f2).map((id, k) => (isStreet(id) ? k : -1)));
    const routeIds = ROUTE.filter((id) => m.getLayer(id));
    const misplaced = routeIds.some((id) => { const k = now.indexOf(id); return k > f2 || k < lastStreet; });
    if (misplaced || streetsLate.length) for (const id of routeIds) m.moveLayer(id, first);
    if (misplaced) for (const id of [ME_ACC, ME_CONE, ME_DOT]) if (m.getLayer(id)) m.moveLayer(id);
  };
  // Kept on every style change (a step's look, layers loading)
  m.on('styledata', () => { try { order(); } catch { /* between loads */ } });
  const ensure = () => {
    if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: empty as never });
    if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'line', source: SRC, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': GUAM.sea, 'line-width': 6 } }, m.getLayer('fx:story-stop') ? 'fx:story-stop' : undefined);
  };
  // the heading cone, drawn once: the walking map's triangle (16 px tall, 16 wide) above the dot, pointing up (north)
  const cone = () => {
    if (m.hasImage(CONE)) return;
    const size = 64, d = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      // the triangle from the top centre (y 0) widening to the dot's top (y 26), mirrored nothing below
      const inside = y <= 26 && Math.abs(x - size / 2) <= (y / 26) * 14;
      const i = (y * size + x) * 4; d[i] = 31; d[i + 1] = 111; d[i + 2] = 229; d[i + 3] = inside ? 140 : 0;
    }
    m.addImage(CONE, { width: size, height: size, data: d }, { pixelRatio: 2 });
  };
  const ensureMe = () => {
    if (!m.getSource(ME)) m.addSource(ME, { type: 'geojson', data: empty as never });
    cone();
    if (!m.getLayer(ME_ACC)) m.addLayer({ id: ME_ACC, type: 'circle', source: ME, paint: { 'circle-radius': 20, 'circle-color': ME_BLUE, 'circle-opacity': 0.12, 'circle-pitch-alignment': 'viewport' } });
    if (!m.getLayer(ME_CONE)) m.addLayer({ id: ME_CONE, type: 'symbol', source: ME, layout: { 'icon-image': CONE, 'icon-rotate': ['get', 'heading'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    if (!m.getLayer(ME_DOT)) m.addLayer({ id: ME_DOT, type: 'circle', source: ME, paint: { 'circle-radius': 8, 'circle-color': ME_BLUE, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport' } });
  };
  // A thick ring flat on the ground round the building in play, and a second one
  // spreading out and fading, cyan as the walked prints. Radius in metres at any zoom: metres / (metres a pixel).
  const metresPx = (m0: number) => ['interpolate', ['exponential', 2], ['zoom'], 10, ['/', ['*', ['get', 'm'], m0], 1], 22, ['/', ['*', ['get', 'm'], m0 * 4096], 1]];
  const ensureRing = () => {
    if (!m.getSource(RING)) m.addSource(RING, { type: 'geojson', data: empty as never });
    const lat = m.getCenter().lat, mpp10 = (156543.03 * Math.cos((lat * Math.PI) / 180)) / 1024, k = 1 / mpp10;
    if (!m.getLayer(RING_L)) m.addLayer({ id: RING_L, type: 'circle', source: RING, filter: ['==', ['get', 'p'], 0], paint: { 'circle-radius': metresPx(k) as never, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': RING_COLOUR, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 3, 18, 9] as never, 'circle-stroke-opacity': 0.9, 'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map' } }, m.getLayer('fx:story-stop') ? 'fx:story-stop' : undefined);
    if (!m.getLayer(RING_P)) m.addLayer({ id: RING_P, type: 'circle', source: RING, filter: ['==', ['get', 'p'], 1], paint: { 'circle-radius': metresPx(k) as never, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': RING_COLOUR, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 2, 18, 6] as never, 'circle-stroke-opacity': ['get', 'o'] as never, 'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map' } }, m.getLayer('fx:story-stop') ? 'fx:story-stop' : undefined);
  };
  // a shoe print drawn once for each foot and colour (grey ahead, cyan walked), its edge smoothed over a pixel: a
  // wide toe, a narrower waist, the heel
  const PRINT_COLOURS: Record<'a' | 'w', [number, number, number]> = { a: [138, 144, 153], w: [34, 211, 238] };
  const foot = (side: 'l' | 'r') => {
    for (const k of ['a', 'w'] as const) {
      const id = `${FOOT(side)}-${k}`;
      if (m.hasImage(id)) continue;
      const w = 32, h = 64, d = new Uint8ClampedArray(w * h * 4), c = PRINT_COLOURS[k];
      // A bare foot: the sole (wide at the ball, narrow at the arch on the inner side, the heel round)
      // and five toes, the big one on the inner side; the left foot's inner side is its right
      const inner = side === 'l' ? 1 : -1;
      const soleHalf = (y: number) => (y < 20 ? 0 : y < 30 ? 8.5 * Math.sqrt(Math.max(0, 1 - ((30 - y) / 10) ** 2)) : y < 40 ? 8.5 : y < 50 ? 8.5 - ((y - 40) / 10) * 2.5 : y < 58 ? 6 + ((y - 50) / 8) * 0.5 : 6.5 * Math.sqrt(Math.max(0, 1 - ((y - 58) / 5.5) ** 2)));
      const toes: [number, number, number][] = [[16 + inner * 5.5, 13, 3.6], [16 + inner * 1.2, 10.5, 2.6], [16 - inner * 2.6, 11.5, 2.3], [16 - inner * 5.6, 13.5, 2.0], [16 - inner * 8, 16.5, 1.7]];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px = x + 0.5, py = y + 0.5;
        // the arch: the inner edge drawn in between the ball and the heel
        const arch = py > 38 && py < 52 ? Math.sin(((py - 38) / 14) * Math.PI) * 3.2 : 0;
        const cx = 16 - inner * arch * 0.5;
        const sole = soleHalf(py) - arch * 0.5 - Math.abs(px - cx);
        let toe = -9;
        for (const [tx, ty, r] of toes) toe = Math.max(toe, r - Math.hypot(px - tx, py - ty));
        const a = Math.max(0, Math.min(1, Math.max(sole, toe) + 0.5));
        const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.round(a * 240);
      }
      m.addImage(id, { width: w, height: h, data: d }, { pixelRatio: 2 });
    }
  };
  const ensureSteps = () => {
    if (!m.getSource(STEPS)) m.addSource(STEPS, { type: 'geojson', data: empty as never });
    foot('l'); foot('r');
    if (!m.getLayer(STEPS_L)) m.addLayer({ id: STEPS_L, type: 'symbol', source: STEPS, layout: { 'icon-image': ['concat', ['get', 'img'], ['case', ['get', 'w'], '-w', '-a']] as never, 'icon-rotate': ['get', 'h'] as never, 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'icon-size': ['interpolate', ['exponential', 2], ['zoom'], 15.5, 0.3, 16.5, 0.36, 18.3, 0.8, 21, 5.2] as never },
      paint: { 'icon-opacity': 0.95 } }, m.getLayer('fx:story-stop') ? 'fx:story-stop' : undefined);
  };
  // the prints along the WHOLE route, left and right in turn, each turned along the way; walked ones flagged
  let stepsFor: [number, number][] | null = null, steps: { type: 'Feature'; properties: { img: string; h: number; w: boolean }; geometry: { type: 'Point'; coordinates: [number, number] } }[] = [];
  const stepsTo = (route: [number, number][], walked: number) => {
    if (stepsFor !== route) {
      stepsFor = route; steps = [];
      const n = Math.floor(cum[cum.length - 1] / STRIDE_M);
      for (let k = 0; k < n; k++) {
        const { point, heading } = pointAlong(route, cum, (k + 0.5) * STRIDE_M);
        const side = k % 2 ? 1 : -1, r = (heading * Math.PI) / 180, lat = (point[1] * Math.PI) / 180;
        const dx = Math.cos(r) * STEP_SIDE_M * side, dy = -Math.sin(r) * STEP_SIDE_M * side; // east, north of the side
        steps.push({ type: 'Feature', properties: { img: FOOT(side < 0 ? 'l' : 'r'), h: heading, w: false }, geometry: { type: 'Point', coordinates: [point[0] + dx / (111320 * Math.cos(lat)), point[1] + dy / 111320] } });
      }
    }
    steps.forEach((f, k) => { f.properties.w = (k + 0.5) * STRIDE_M <= walked; });
    return { type: 'FeatureCollection', features: steps };
  };
  const ensureHi = () => {
    if (!m.getSource(HI)) m.addSource(HI, { type: 'geojson', data: empty as never });
    if (!m.getLayer(HI_L)) m.addLayer({ id: HI_L, type: 'circle', source: HI, paint: { 'circle-radius': 26, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': GUAM.coral, 'circle-stroke-width': 4, 'circle-pitch-alignment': 'viewport' } });
  };
  // the route's cumulative metres, once per route (the walking map's state.cum)
  let cumFor: [number, number][] | null = null, cum: number[] = [];
  // the last frame, put back whenever the style changes (the story out of the clip sends one frame a step: a style
  // reload after it would lose the prints and bring the dashed line back)
  let last: QuizFrame | null = null, busy = false;
  const apply = (q: QuizFrame | null) => { last = q; if (busy) return; busy = true; try { applyNow(q); } catch { /* the style is between loads: the next frame or style event sets it */ } finally { busy = false; } };
  m.on('styledata', () => { if (last && !busy) apply(last); });
  const applyNow = (q: QuizFrame | null) => {
    // No isStyleLoaded gate, it stays false while any
    // tile loads; the walking map sets its sources on every position.
    if (!m.getStyle()) return;
    if (!q?.route) setFigure(m, 'walker', null);
    if (!q) setAskPop(m, null); else if ('ask' in q) setAskPop(m, q.ask ?? null);
    if (!q) maquettesOf.get(m)?.setHatch(null, 0); else if ('hatch' in q) maquettesOf.get(m)?.setHatch(q.hatch?.id ?? null, q.hatch?.k ?? 0);
    if (q?.ring) {
      ensureRing(); order();
      const ph = q.ring.phase, r0 = q.ring.m ?? RING_M;
      (m.getSource(RING) as GeoJSONSource).setData({ type: 'FeatureCollection', features: [
        { type: 'Feature', properties: { p: 0, m: r0, o: 0.9 }, geometry: { type: 'Point', coordinates: q.ring.at } },
        { type: 'Feature', properties: { p: 1, m: r0 * (1 + 0.75 * ph), o: 0.85 * (1 - ph) }, geometry: { type: 'Point', coordinates: q.ring.at } },
      ] } as never);
    } else (m.getSource(RING) as GeoJSONSource | undefined)?.setData(empty as never);
    if (q?.route && q.walkedM != null) {
      if (cumFor !== q.route) { cumFor = q.route; cum = cumulative(q.route); }
      // Footprints as the route draws, no dot and no solid walked line (the dashed route stays ahead)
      ensureSteps(); order();
      // the prints are the route: the dashed line, its casing and the done legs hidden
      for (const id of ['fx:story-leg-done', 'fx:story-leg', 'fx:story-leg-casing']) if (m.getLayer(id) && m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none');
      (m.getSource(STEPS) as GeoJSONSource).setData(stepsTo(q.route, q.walkedM) as never);
      { const at = pointAlong(q.route, cum, q.walkedM), walking = q.walking === true, wm = q.walkedM;
        void figureLayer(m, WALKER_COLOUR).then(() => setFigure(m, 'walker', { ...onGround(m, at.point[0], at.point[1], at.heading, walking ? wm : null), scale: WALKER_SCALE })); }
      (m.getSource(SRC) as GeoJSONSource | undefined)?.setData(empty as never);
      (m.getSource(ME) as GeoJSONSource | undefined)?.setData(empty as never);
      return;
    }
    // The results' linked ranking: the stop of the lit bar ringed on the map.
    if (q?.hi != null && q.stops?.[q.hi]) { ensureHi(); (m.getSource(HI) as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: q.stops[q.hi] } }); }
    else (m.getSource(HI) as GeoJSONSource | undefined)?.setData(empty as never);
    if (!q?.leg) { (m.getSource(SRC) as GeoJSONSource | undefined)?.setData(empty as never); (m.getSource(ME) as GeoJSONSource | undefined)?.setData(empty as never); return; }
    ensure(); ensureMe();
    const walked = legLine(q.leg.from, q.leg.to, q.leg.k, q.leg.line);
    (m.getSource(SRC) as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: walked } });
    // the dot at the walked line's end, its cone along the last stretch (the walking map's setPosition)
    const end = walked[walked.length - 1], prev = walked.length > 1 ? walked[walked.length - 2] : q.leg.from;
    (m.getSource(ME) as GeoJSONSource).setData({ type: 'Feature', properties: { heading: bearingOf(prev, end) }, geometry: { type: 'Point', coordinates: end } });
  };
  onQuizMap(apply);
}
