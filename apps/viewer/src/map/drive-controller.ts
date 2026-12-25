// Driving and flying: the vehicle layer in the map's own context, the chase camera with the look-around, the
// streets to stay on (and what they say: the name, the speed, the next crossing), the runways, the ground height and
// the camera's smoothed ground (N6). Attached once to a map; the drive panel and the video export push each frame
// through `driveMap`. Returns the detach.
import type { Map as MLMap } from 'maplibre-gl';
import type { VehicleLook } from '../three/vehicle-layer';
import type { Place, Theme } from '../core/types';
import { finestFeatures, linesOf, polygonsOf } from '../core/tiles';
import { fxOf } from '../core/fx';
import { sunAt } from './atmosphere';
import { firstLabel, vectorSource } from './streets';
import { driveMap, type DriveFrame } from './drive-handle';
import { streetSurfaceOf } from './street-surface';
import { CHASE, chaseCamera, toLngLat, toLocal, type Segment, type WaterPolygon } from '../core/drive';
import { crossStreet, crossingAhead, nearestWay, type CrossingPt, type WaySeg } from '../core/street-info';
import { signalsAhead } from '../core/drive-signs';
import { cumulative, progressAt } from '../core/route';
import { roadWidth } from '../three/roads';
import { nightLights, orderThree } from './three-layers';
import { addSource } from './style-layers';

export interface DriveDeps {
  /** The view as it is now: the theme, the place, the clock, reduced motion. */
  now: () => { place: Place; theme: Theme; time?: string; reducedMotion: boolean };
  /** Recount the features in view (the map is never idle while driving). */
  collect: () => void;
  /** Hands MapView the vehicle's look setter (a tuned look reaches the car). */
  setVehicleLook: (f: (look: Partial<VehicleLook>) => void) => void;
}

/** The vehicle's look from the theme: its lights in the theme's sun, then the theme's own vehicle values. */
export function vehicleLook(theme: Theme): Partial<import('../three/vehicle-layer').VehicleLook> {
  return { warm: theme.ui?.sun ?? '#ffd166', accent: theme.ui?.['accent-graphic'] ?? theme.palette.accent, ...(theme.fx?.vehicle ?? {}) };
}

export function attachDrive(m: MLMap, deps: DriveDeps): () => void {
  let layer: import('../three/vehicle-layer').VehicleLayer | null = null;
  let loading = false;
  let pending: DriveFrame | null = null;
  // The camera's ground (N6): a smoothed terrain proxy, loaded with the drive; the eye reads it, the vehicle keeps the
  // real ground. While the chase camera runs, the map's centre is not clamped to the terrain (the proxy sets its
  // elevation), so the view does not bob with every pit and spike under the centre.
  let proxy: import('../core/terrain-proxy').TerrainProxy | null = null;
  let proxyParams = '';
  let unclamped = false;
  const sample = (lng: number, lat: number) => (m.getTerrain() ? m.queryTerrainElevation([lng, lat]) : null);
  const proxyReady = () => {
    const p = fxOf(deps.now().theme).cameraGround;
    const key = JSON.stringify(p);
    if (proxy && key !== proxyParams) { proxy.reset(p); proxyParams = key; }
    if (!proxy && !proxyParams) {
      proxyParams = key;
      void import('../core/terrain-proxy').then(({ TerrainProxy }) => { proxy = new TerrainProxy(sample, p); });
    }
    return proxy;
  };
  const clampCentre = (clamp: boolean) => {
    if (clamp === !unclamped) return;
    unclamped = !clamp;
    m.setCenterClampedToGround(clamp);
    if (clamp) proxy?.reset();
  };
  const ensure = () => {
    if (layer || loading) return;
    loading = true;
    void import('../three/vehicle-layer').then(({ VehicleLayer }) => {
      loading = false;
      if (!m.getStyle()) return;
      layer = new VehicleLayer({ ...vehicleLook(deps.now().theme), car: deps.now().place.car ?? 'generic' });
      // Under the labels, and under the height fog (the car drives inside it).
      if (!m.getLayer('three:vehicle')) { m.addLayer(layer, firstLabel(m)); orderThree(m, firstLabel(m)); }
      if (pending) push(pending);
    });
  };
  const segmentsOf = (sourceLayer: string, origin: [number, number], lng: number, lat: number, radiusM: number, width: (p: Record<string, unknown>) => number, pref?: (p: Record<string, unknown>) => number): Segment[] => {
    const src = vectorSource(m);
    if (!src || !m.getSource(src)) return [];
    const out: Segment[] = [];
    const k = Math.cos((lat * Math.PI) / 180);
    const dLng = radiusM / (111320 * k), dLat = radiusM / 111320;
    for (const f of finestFeatures(m, src, sourceLayer)) {
      const props = (f.properties ?? {}) as Record<string, unknown>;
      const hw = width(props) / 2;
      if (!hw) continue;
      const pr = pref?.(props);
      const parts = linesOf(f.geometry);
      for (const part of parts) {
        for (let i = 0; i < part.length - 1; i++) {
          const [ax, ay] = part[i], [bx, by] = part[i + 1];
          // Keep a segment whose box overlaps the search box (a long street passes through with both ends outside).
          if (Math.max(ax, bx) < lng - dLng || Math.min(ax, bx) > lng + dLng) continue;
          if (Math.max(ay, by) < lat - dLat || Math.min(ay, by) > lat + dLat) continue;
          const a = toLocal(origin, ax, ay), b = toLocal(origin, bx, by);
          out.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], halfWidth: hw, bridge: props.brunnel === 'bridge', ...(pr ? { pref: pr } : {}) });
        }
      }
      if (out.length > 4000) break;
    }
    return out;
  };
  // Looking around while driving: a drag turns the view around the vehicle and tilts it, the wheel brings the eye
  // closer or further, a double click puts the chase camera back. The map's own handlers are off meanwhile, so they
  // do not fight the chase; they come back when the drive ends.
  const look = { yaw: 0, pitch: 0, zoom: 0 };
  let drag: { x: number; y: number } | null = null;
  let lastInput = 0; // when the mouse last turned the view; after a pause it turns back behind the vehicle
  const LOOK_HOLD = 3, LOOK_EASE = 2.5; // seconds held, per-second ease rate (tunable)
  const canvas = m.getCanvas();
  const onDown = (e: PointerEvent) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    look.yaw = ((look.yaw - (e.clientX - drag.x) * 0.3 + 540) % 360) - 180;
    look.pitch = Math.max(-50, Math.min(25, look.pitch - (e.clientY - drag.y) * 0.2));
    drag = { x: e.clientX, y: e.clientY };
    lastInput = performance.now();
  };
  const onUp = () => { drag = null; };
  const onWheel = (e: WheelEvent) => { e.preventDefault(); look.zoom = Math.max(-2.5, Math.min(1.5, look.zoom - e.deltaY * 0.002)); lastInput = performance.now(); };
  const onDbl = (e: MouseEvent) => { e.preventDefault(); look.yaw = 0; look.pitch = 0; look.zoom = 0; };
  const handlers = [m.dragPan, m.dragRotate, m.scrollZoom, m.touchZoomRotate, m.doubleClickZoom, m.keyboard];
  let looking = false;
  const startLooking = () => {
    if (looking) return;
    looking = true;
    for (const h of handlers) h.disable();
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('dblclick', onDbl);
  };
  const stopLooking = () => {
    if (!looking) return;
    looking = false;
    for (const h of handlers) h.enable();
    canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('dblclick', onDbl);
    look.yaw = 0; drag = null;
  };
  let lastCount = 0;
  let driveRouteKey = '';
  let driveCum: number[] = [];
  let zoomCap: number | null = null; // the map's own zoom limit while the rider's eye has raised it
  const push = (f: DriveFrame | null) => {
    if (!f) {
      if (zoomCap !== null) { m.setMaxZoom(zoomCap); zoomCap = null; }
      pending = null;
      if (layer && m.getLayer('three:vehicle')) m.removeLayer('three:vehicle');
      layer = null;
      stopLooking();
      clampCentre(true);
      if (m.getLayer('od:streets-probe')) m.removeLayer('od:streets-probe');
      void import('./route-ribbon').then(({ clearRoute }) => clearRoute(m, 'drive'));
      driveRouteKey = '';
      m.keyboard.enable(); // also after an export, which never started the look-around
      deps.collect();
      return;
    }
    // The map is never idle while driving, so the list and the numbers would keep the view where the drive began:
    // recount them once a second instead.
    const now = performance.now();
    if (now - lastCount > 1000) { lastCount = now; deps.collect(); }
    // The rider's eye at 1.5 m needs a zoom past MapLibre's default 22 (24 is its own limit).
    if (f.pov && zoomCap === null) { zoomCap = m.getMaxZoom(); m.setMaxZoom(24); }
    else if (!f.pov && zoomCap !== null) { m.setMaxZoom(zoomCap); zoomCap = null; }
    if (f.follow) startLooking(); else m.keyboard.disable();
    // A route to follow: the ribbon with the share done at the vehicle.
    if (f.route && f.route.length > 1) {
      const [vl, va] = toLngLat(f.origin, f.state.x, f.state.y);
      if (driveRouteKey !== f.route.length + f.route[0].join()) { driveRouteKey = f.route.length + f.route[0].join(); driveCum = cumulative(f.route); }
      const route = f.route;
      void import('./route-ribbon').then(({ setRoute }) => setRoute(m, 'drive', route, progressAt(route, driveCum, [vl, va]), fxOf(deps.now().theme).route, deps.now().theme, firstLabel(m)));
    }
    if (!layer) { pending = f; ensure(); return; }
    layer.setNight(nightLights(deps.now().theme, sunAt(deps.now().place, deps.now().time)));
    layer.set(f.kind, f.origin, f.state, f.dt, f.attitude, f.trail, f.pov);
    layer.setSign(f.kind === 'car' ? f.sign ?? null : null, f.state);
    if (!f.follow) return;
    const px = proxyReady();
    const [vLng, vLat] = toLngLat(f.origin, f.state.x, f.state.y);
    const cam = chaseCamera(f.state, f.origin, f.kind, m.getContainer().clientHeight || 1080, px ? px.at(vLng, vLat) : f.ground ?? 0, f.view ?? CHASE[f.kind]);
    const elevation = px && m.getTerrain() ? px.track(cam.lng, cam.lat, f.dt) : undefined;
    clampCentre(elevation === undefined);
    // Left alone for a few seconds, the view turns back behind the vehicle, so it never stays lost off-frame; the
    // distance (wheel) and the tilt (vertical drag) stay as set until Recentre / double click.
    if (!drag && performance.now() - lastInput > LOOK_HOLD * 1000) {
      const k = Math.min(1, LOOK_EASE * f.dt);
      look.yaw -= look.yaw * k;
    }
    if (!deps.now().reducedMotion) m.jumpTo({ center: [cam.lng, cam.lat], zoom: cam.zoom + look.zoom, bearing: cam.bearing + look.yaw, pitch: Math.max(15, Math.min(85, cam.pitch + look.pitch)), elevation });
    else {
      // Reduced motion: the camera holds still and only re-centres once the vehicle nears the edge of the view.
      const p = m.project([cam.lng, cam.lat]);
      const c = m.getContainer();
      if (p.x < c.clientWidth * 0.2 || p.x > c.clientWidth * 0.8 || p.y < c.clientHeight * 0.2 || p.y > c.clientHeight * 0.8) m.jumpTo({ center: [cam.lng, cam.lat] });
    }
  };
  deps.setVehicleLook((look) => layer?.setLook({ ...look, car: deps.now().place.car ?? 'generic' }));
  driveMap.current = {
    push,
    recentre: () => { look.yaw = 0; look.pitch = 0; look.zoom = 0; lastInput = 0; },
    roads: (origin, lng, lat, r) => segmentsOf('transportation', origin, lng, lat, r, (p) => (p.brunnel === 'tunnel' ? 0 : roadWidth(String(p.class ?? '')))),
    water: (origin, lng, lat, r) => {
      const src = vectorSource(m);
      if (!src || !m.getSource(src)) return [];
      const k = Math.cos((lat * Math.PI) / 180), dLng = r / (111320 * k), dLat = r / 111320;
      const out: WaterPolygon[] = [];
      for (const f of finestFeatures(m, src, 'water')) {
        for (const poly of polygonsOf(f.geometry)) {
          const outer = poly[0] as [number, number][];
          if (!outer.some(([x, y]) => Math.abs(x - lng) < dLng && Math.abs(y - lat) < dLat) && !(Math.min(...outer.map((c) => c[0])) < lng && Math.max(...outer.map((c) => c[0])) > lng && Math.min(...outer.map((c) => c[1])) < lat && Math.max(...outer.map((c) => c[1])) > lat)) continue;
          out.push((poly as [number, number][][]).map((ring) => ring.map(([x, y]) => toLocal(origin, x, y) as [number, number])));
        }
      }
      return out;
    },
    paths: (origin, lng, lat, r, pick) => segmentsOf('transportation', origin, lng, lat, r, (p) => pick(p)?.width ?? 0, (p) => pick(p)?.pref ?? 0),
    runways: (origin, lng, lat, r) => segmentsOf('aeroway', origin, lng, lat, r, (p) => (p.class === 'runway' ? 45 : 0)),
    street: (origin, lng, lat, heading) => {
      const p = deps.now().place;
      const key = `${p.id}/streets`;
      if (!p.sources.streets) return { way: null, crossing: null, mapped: false };
      // The streets source rides along only while driving: added on the first ask, with a transparent line so its
      // tiles load (a source no layer uses loads nothing).
      if (!m.getSource(key)) { addSource(m, p, 'streets'); }
      if (!m.getLayer('od:streets-probe')) m.addLayer({ id: 'od:streets-probe', type: 'line', source: key, 'source-layer': 'ways', paint: { 'line-opacity': 0, 'line-width': 1 } }, firstLabel(m));
      const [x, y] = toLocal(origin, lng, lat);
      const k = Math.cos((lat * Math.PI) / 180), dLng = 520 / (111320 * k), dLat = 520 / 111320;
      const near = (c: [number, number]) => Math.abs(c[0] - lng) < dLng && Math.abs(c[1] - lat) < dLat;
      const segs: WaySeg[] = [];
      for (const f of finestFeatures(m, key, 'ways')) {
        const parts = linesOf(f.geometry);
        for (const part of parts) for (let i = 0; i < part.length - 1; i++) {
          const a = part[i] as [number, number], b = part[i + 1] as [number, number];
          if (!near(a) && !near(b)) continue;
          const [ax, ay] = toLocal(origin, a[0], a[1]), [bx, by] = toLocal(origin, b[0], b[1]);
          segs.push({ ax, ay, bx, by, props: (f.properties ?? {}) as Record<string, unknown> });
        }
      }
      const pts: CrossingPt[] = [];
      for (const f of finestFeatures(m, key, 'crossings')) {
        if (f.geometry.type !== 'Point') continue;
        const c = f.geometry.coordinates as [number, number];
        if (!near(c)) continue;
        const [cx, cy] = toLocal(origin, c[0], c[1]);
        pts.push({ x: cx, y: cy, signals: f.properties?.signals === 1, kind: typeof f.properties?.crossing === 'string' ? f.properties.crossing : null });
      }
      const way = nearestWay(segs, x, y);
      return { way, cross: way ? crossStreet(segs, x, y, way.name) : null, crossing: crossingAhead(pts, x, y, heading), mapped: true, signalsAhead: signalsAhead(pts, x, y, heading) };
    },
    ground: (lng, lat) => m.queryTerrainElevation([lng, lat]) ?? 0,
    road: (lng, lat) => streetSurfaceOf.get(m)?.heightAt(lng, lat) ?? null,
    proxyGround: (lng, lat) => { const px = proxyReady(); return px && m.getTerrain() ? px.at(lng, lat) : m.queryTerrainElevation([lng, lat]) ?? 0; },
    pick: (cb) => { picker = cb; },
  };
  let picker: ((lng: number, lat: number) => void) | null = null;
  const onClick = (ev: import('maplibre-gl').MapMouseEvent) => picker?.(ev.lngLat.lng, ev.lngLat.lat);
  m.on('click', onClick);
  return () => { m.off('click', onClick); driveMap.current = null; push(null); };
}
