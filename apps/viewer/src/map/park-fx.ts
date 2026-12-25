import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { lookOf, rgb } from '../core/park-fx-common';
import { fxOff } from './fx-off';
import { prefersReducedMotion } from '../core/motion';
import { carParks, heroPolygons, statsOf } from './park-fx-data';
import { GREEN_WAVE, frontRing, pulseAt, waveOf, type GreenWaveLook } from '../core/green-wave';
import { GATHER_SQUARE, flyerAt, flyers, type GatherSquareLook } from '../core/gather-square';
import { PARK_PEOPLE, walkerAt, walkerIn, walkers, type ParkPeopleLook } from '../core/park-people';
import { PARK_BIRDS, birdAt, type ParkBirdsLook } from '../core/park-birds';
import { PARK_MOTES, moteAt, motesShown, type ParkMotesLook } from '../core/park-motes';
import { WIND_LEAVES, leafAt, windVector, type WindLeavesLook } from '../core/wind-leaves';
import { SINK_RIPPLE, ripplesAt, type SinkRippleLook } from '../core/sink-ripple';
import { pointsIn } from '../core/park-fx-common';
import { windOf } from './park-fx-data';
import { COOL_AIR, coolAt, coolCard, type CoolAirLook } from '../core/cool-air';
import { PLACE_NOTES, noteLines, typed, type CheckedPark, type PlaceNotesLook } from '../core/place-notes';
import { BREATHING_DENSITY, breathAt, densityDots, type BreathingDensityLook } from '../core/breathing-density';
import { geojsonOf } from './park-fx-data';
import { PARK_BREATH, breathOf, type ParkBreathLook } from '../core/park-breath';
import { PARK_FOUNTAIN, basinRipple, dropAt, type ParkFountainLook } from '../core/park-fountain';
import { POND_RIPPLES, pondRing, type PondRipplesLook } from '../core/pond-ripples';
import { SPACE_DOTS, spaceGrid, spaceKind, type SpaceDotsLook } from '../core/space-dots';
import { PARK_PATHS, pathDots, type ParkPathsLook } from '../core/park-paths';
import { FLOATING_GLYPHS, glyphAt, type FloatingGlyphsLook } from '../core/floating-glyphs';
import { MORPH_LEAF, leafPoint, morphAt, type MorphLeafLook } from '../core/morph-leaf';
import { HA_COUNTER, counterAt, reachedShare, type HaCounterLook } from '../core/ha-counter';

type Theme = { fx?: unknown };
type Made = CustomLayerInterface | CustomLayerInterface[] | null;
interface Entry<L extends { enabled: boolean }> { key: string; base: L; make: (m: MLMap, place: Place, look: { current: L }) => Promise<Made> }
const live = new WeakMap<MLMap, Map<string, { place: string; layers: CustomLayerInterface[]; look: { current: unknown } }>>();

/** The hero car park's centre from the manifest (utopia.stats.hero_lng / hero_lat), null without it. */
async function heroAt(place: Place): Promise<[number, number] | null> {
  const s = await statsOf(place, 'utopia');
  return Number.isFinite(Number(s.hero_lng)) && s.hero_lng !== undefined ? [Number(s.hero_lng), Number(s.hero_lat)] : null;
}

const greenWave: Entry<GreenWaveLook> = {
  key: 'greenWave', base: GREEN_WAVE,
  async make(m, place, look) {
    const [hero, parks] = await Promise.all([heroAt(place), carParks(place)]);
    if (!hero || !parks.length) return null;
    const { d, max } = waveOf(hero, parks);
    const { FxRingsLayer } = await import('../three/fx-rings-layer');
    let local: [number, number][] | null = null;
    const ground = new Float32Array(parks.length).fill(NaN);
    return new FxRingsLayer('three:green-wave', hero, parks.length + 1, (_t, stage, out, toLocal) => {
      const L = look.current, city = stage.city;
      if (city <= 0.001 || city >= 0.999) return 0;
      local ??= parks.map((p) => toLocal(p.lng, p.lat));
      const c = rgb(L.color), fc = rgb(L.frontColor), g0 = m.queryTerrainElevation?.(hero) ?? 0;
      let n = 0;
      const f = L.front ? frontRing(max, city, L.span) : null;
      if (f) { out.ring.set([0, 0, f.r, L.frontWidth], 0); out.col.set([...fc, f.a * 0.6], 0); out.z[0] = g0; n = 1; }
      parks.forEach((p, i) => {
        const r = pulseAt(d[i], max, p.ha, city, L);
        if (!r) return;
        if (Number.isNaN(ground[i])) ground[i] = m.queryTerrainElevation?.([p.lng, p.lat]) ?? g0;
        out.ring.set([local![i][0], local![i][1], r.r, L.width], n * 4); out.col.set([...c, r.a], n * 4); out.z[n] = ground[i]; n++;
      });
      return n;
    }, { absolute: true });
  },
};

/** The page's language (the app sets it on <html>), for the texts drawn in the scene. */
const langNow = (): 'en' | 'ro' => (typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en');

const haCounter: Entry<HaCounterLook> = {
  key: 'haCounter', base: HA_COUNTER,
  async make(_m, place, look) {
    const [hero, parks, stats] = await Promise.all([heroAt(place), carParks(place), statsOf(place, 'utopia')]);
    if (!hero) return null;
    const { d, max } = waveOf(hero, parks);
    const ha = parks.map((p) => p.ha);
    const { FxLabelsLayer } = await import('../three/fx-labels-layer');
    const layer = new FxLabelsLayer('three:ha-counter', hero, [{ at: hero, lift: look.current.lift }], (_t, stage) => [counterAt(stage, reachedShare(d, ha, max, stage.city, GREEN_WAVE.span), stats, langNow())]);
    return layer;
  },
};

/** The square's centre as map/park-grow.ts draws it (east of the centre, on open ground). */
const SQUARE_AT: [number, number] = [23.66, 46.745];

const gatherSquare: Entry<GatherSquareLook> = {
  key: 'gatherSquare', base: GATHER_SQUARE,
  async make(m, place, look) {
    const [parks, stats] = await Promise.all([carParks(place), statsOf(place, 'utopia')]);
    const side = Number(stats.parking_square_side_m) || 0;
    if (!parks.length || !side) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let fl: ReturnType<typeof flyers> | null = null, from: Float32Array | null = null, perHa = look.current.perHa;
    let to = 0;
    const max = parks.reduce((a, p) => a + Math.max(1, Math.round(p.ha / Math.min(perHa, 0.05))), 0);
    return new FxPointsLayer('three:gather-square', SQUARE_AT, max, 'dot', (_t, stage, out, toLocal) => {
      const L = look.current;
      if (stage.square <= 0.001) return 0;
      if (!fl || perHa !== L.perHa) {
        perHa = L.perHa;
        fl = flyers(parks, parks.map((p) => toLocal(p.lng, p.lat)), side, Math.max(0.05, perHa)).slice(0, max);
        from = new Float32Array(parks.length).fill(NaN);
        to = m.queryTerrainElevation?.(SQUARE_AT) ?? 0;
      }
      const c = rgb(L.color);
      let n = 0;
      for (const f of fl) {
        const p = flyerAt(f, stage.square, L);
        if (!p) continue;
        const i = f.park;
        if (Number.isNaN(from![i])) from![i] = m.queryTerrainElevation?.([parks[i].lng, parks[i].lat]) ?? to;
        const g = from![i] + (to - from![i]) * p.landed;
        out.pos.set([p.x, p.y, g + p.z + 2], n * 3);
        out.size[n] = 12 + 16 * p.landed; out.spin[n] = 0;
        out.col.set([...c, 0.95], n * 4);
        n++;
      }
      return n;
    }, { absolute: true });
  },
};

/** The hero car park's footprint in a layer's local metres (and its centre), null without one. */
async function heroLocal(place: Place, src?: string) {
  const [polys, at] = await Promise.all([heroPolygons(place, src), heroAt(place)]);
  // A step's own hero: its centre from its polygon (the manifest's point is the default hero's).
  const ring = polys[0]?.[0];
  const hero = src && ring?.length ? ([ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length] as [number, number]) : at;
  if (!polys.length || !hero) return null;
  return { hero, polys, local: (toLocal: (lng: number, lat: number) => [number, number]) => polys.map((poly) => poly.map((ring) => ring.map(([x, y]) => toLocal(x, y) as number[]))) };
}

const parkPeople: Entry<ParkPeopleLook> = {
  key: 'parkPeople', base: PARK_PEOPLE,
  async make(_m, place, look) {
    const h = await heroLocal(place, (look as { src?: string }).src);
    if (!h) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let w: ReturnType<typeof walkers> | null = null, count = 0;
    return new FxPointsLayer('three:park-people', h.hero, 400, 'dot', (t, stage, out, toLocal) => {
      const L = look.current;
      if (stage.hero <= 0.3) return 0;
      if (!w || count !== L.count) { count = Math.min(400, L.count); w = walkers(h.local(toLocal), count); }
      const cols = L.colors.map(rgb);
      let n = 0;
      w.forEach((x, i) => {
        if (!walkerIn(i, w!.length, stage.hero)) return;
        const [px, py] = walkerAt(x, t, L.speed);
        out.pos.set([px, py, 1.2], n * 3); out.size[n] = L.size; out.spin[n] = 0;
        out.col.set([...cols[i % cols.length], 1], n * 4); n++;
      });
      return n;
    });
  },
};

const parkBirds: Entry<ParkBirdsLook> = {
  key: 'parkBirds', base: PARK_BIRDS,
  async make(_m, place, look) {
    const hero = await heroAt(place);
    if (!hero) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    return new FxPointsLayer('three:park-birds', hero, 200, 'bird', (t, stage, out) => {
      const L = look.current, c = rgb(L.color);
      let n = 0;
      for (let i = 0; i < Math.min(200, L.count); i++) {
        const b = birdAt(i, t, stage.hero, L);
        if (!b) continue;
        out.pos.set([b.x, b.y, b.z], n * 3); out.size[n] = L.size * b.beat; out.spin[n] = 0; out.col.set([...c, 0.95], n * 4); n++;
      }
      return n;
    });
  },
};

const parkMotes: Entry<ParkMotesLook> = {
  key: 'parkMotes', base: PARK_MOTES,
  async make(_m, place, look) {
    const h = await heroLocal(place, (look as { src?: string }).src);
    if (!h) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let base: [number, number][] | null = null, count = 0;
    return new FxPointsLayer('three:park-motes', h.hero, 600, 'glow', (t, stage, out, toLocal) => {
      const L = look.current, shown = motesShown(Math.min(600, L.count), stage.hero);
      if (!shown) return 0;
      if (!base || count !== L.count) { count = L.count; base = pointsIn(h.local(toLocal), Math.min(600, L.count), 61); }
      const c = rgb(L.color);
      let n = 0;
      for (let i = 0; i < Math.min(shown, base.length); i++) {
        const m = moteAt(i, t, L);
        out.pos.set([base[i][0] + m.dx, base[i][1] + m.dy, m.z], n * 3); out.size[n] = L.size; out.spin[n] = 0; out.col.set([...c, m.glow], n * 4); n++;
      }
      return n;
    }, { additive: true });
  },
};

const windLeaves: Entry<WindLeavesLook> = {
  key: 'windLeaves', base: WIND_LEAVES,
  async make(_m, place, look) {
    const [hero, w] = await Promise.all([heroAt(place), windOf(place)]);
    if (!hero) return null;
    const wind = windVector(w?.direction_deg, w?.speed_kmh, look.current.minSpeed);
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    return new FxPointsLayer('three:wind-leaves', hero, 500, 'leaf', (t, stage, out) => {
      const L = look.current;
      const share = L.always ? 1 : Math.max(0, Math.min(1, stage.hero * 1.5));
      const shown = Math.round(Math.min(500, L.count) * share);
      if (!shown) return 0;
      const cols = L.colors.map(rgb), v = { dir: wind.dir, speed: Math.max(L.minSpeed, wind.speed) };
      for (let i = 0; i < shown; i++) {
        const l = leafAt(i, t, v, L);
        out.pos.set([l.x, l.y, l.z], i * 3); out.size[i] = L.size; out.spin[i] = l.spin; out.col.set([...cols[i % cols.length], 0.95], i * 4);
      }
      return shown;
    });
  },
};

const sinkRipple: Entry<SinkRippleLook> = {
  key: 'sinkRipple', base: SINK_RIPPLE,
  async make(_m, place, look) {
    const hero = await heroAt(place);
    if (!hero) return null;
    const { FxRingsLayer } = await import('../three/fx-rings-layer');
    return new FxRingsLayer('three:sink-ripple', hero, 4, (_t, stage, out) => {
      const L = look.current, rs = ripplesAt(stage.asphalt, stage.hero, L);
      rs.forEach((r, i) => { out.ring.set([0, 0, r.r, L.width], i * 4); out.col.set([...rgb(r.done ? L.doneColor : L.color), r.a], i * 4); out.z[i] = 0; });
      return rs.length;
    });
  },
};

const coolAir: Entry<CoolAirLook> = {
  key: 'coolAir', base: COOL_AIR,
  async make(m, place, look) {
    const [hero, parks, stats] = await Promise.all([heroAt(place), carParks(place), statsOf(place, 'heat-equity')]);
    if (!hero || !parks.length) return null;
    const { d, max } = waveOf(hero, parks);
    const [{ FxPointsLayer }, { FxLabelsLayer }] = await Promise.all([import('../three/fx-points-layer'), import('../three/fx-labels-layer')]);
    let local: [number, number][] | null = null;
    const ground = new Float32Array(parks.length).fill(NaN);
    const MAX = parks.length * 4;
    const air = new FxPointsLayer('three:cool-air', hero, MAX, 'glow', (t, stage, out, toLocal) => {
      const L = look.current;
      if (stage.city <= 0.001) return 0;
      local ??= parks.map((p) => toLocal(p.lng, p.lat));
      const reach = Math.min(1, stage.city) * max * (1 + GREEN_WAVE.span), c = rgb(L.color), per = Math.min(4, L.perPark);
      let n = 0;
      parks.forEach((p, i) => {
        const reached = (reach - d[i]) / (GREEN_WAVE.span * max);
        if (reached <= 0) return;
        if (Number.isNaN(ground[i])) ground[i] = m.queryTerrainElevation?.([p.lng, p.lat]) ?? 0;
        for (let k = 0; k < per; k++) {
          const a = coolAt(i * 5 + k + 1, t, reached * (1 - stage.square * 0.5), L);
          out.pos.set([local![i][0] + a.dx, local![i][1] + a.dy, ground[i] + a.z], n * 3); out.size[n] = L.size; out.spin[n] = 0; out.col.set([...c, a.a], n * 4); n++;
        }
      });
      return n;
    }, { additive: true, absolute: true });
    const lines = coolCard(stats, langNow());
    if (!look.current.label || !lines.length) return air;
    const card = new FxLabelsLayer('three:cool-air-card', hero, [{ at: hero, lift: look.current.lift }], (_t, stage) => [{ lines: coolCard(stats, langNow()), alpha: Math.max(0, Math.min(1, (stage.city - 0.6) / 0.3)) * (1 - stage.square) }]);
    return [air, card];
  },
};

const placeNotes: Entry<PlaceNotesLook> = {
  key: 'placeNotes', base: PLACE_NOTES,
  async make(_m, place, look) {
    const src = place.sources?.['parking-check'] as { url?: string } | undefined;
    const fc = src?.url ? await geojsonOf(src.url) : null;
    const parks = (fc?.features ?? []).filter((f) => f.geometry?.type === 'Point').map((f) => ({ at: f.geometry.coordinates as [number, number], p: f.properties as unknown as CheckedPark }));
    if (!parks.length) return null;
    const c = parks.reduce((a, x) => [a[0] + x.at[0] / parks.length, a[1] + x.at[1] / parks.length], [0, 0]) as [number, number];
    const { FxLabelsLayer } = await import('../three/fx-labels-layer');
    let first = -1;
    return new FxLabelsLayer('three:place-notes', c, parks.map((x) => ({ at: x.at, lift: look.current.lift })), (t) => {
      if (first < 0) first = t;
      const chars = typed(t - first, look.current.cps);
      return parks.map((x) => ({ lines: noteLines(x.p, langNow()), alpha: 1, chars }));
    });
  },
};

const breathingDensity: Entry<BreathingDensityLook> = {
  key: 'breathingDensity', base: BREATHING_DENSITY,
  async make(m, place, look) {
    const src = place.sources?.['census-grid'] as { url?: string } | undefined;
    const fc = src?.url ? await geojsonOf(src.url) : null;
    const cells = (fc?.features ?? []).filter((f) => f.geometry?.type === 'Polygon').map((f) => ({ ring: (f.geometry.coordinates as number[][][])[0], people: Number(f.properties?.census) || 0 }));
    if (!cells.length) return null;
    const centre = place.center as [number, number];
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let dots: [number, number][] | null = null, local: [number, number][] = [], dist: Float32Array = new Float32Array(0), ground: Float32Array = new Float32Array(0), per = 0;
    return new FxPointsLayer('three:breathing-density', centre, 8000, 'dot', (t, stage, out, toLocal) => {
      const L = look.current, show = L.withCity ? Math.min(1, stage.city * 2) : 1;
      if (show <= 0.001) return 0;
      if (!dots || per !== L.perDot) {
        per = L.perDot; dots = densityDots(cells, Math.max(20, per)).slice(0, 8000);
        local = dots.map(([x, y]) => toLocal(x, y)); dist = Float32Array.from(local, ([x, y]) => Math.hypot(x, y));
        ground = new Float32Array(dots.length).fill(NaN);
      }
      const c = rgb(L.color);
      for (let i = 0; i < local.length; i++) {
        if (Number.isNaN(ground[i])) ground[i] = m.queryTerrainElevation?.(dots[i]) ?? 0;
        const b = breathAt(dist[i], t, L.period);
        out.pos.set([local[i][0], local[i][1], ground[i] + 3], i * 3); out.size[i] = L.size * (0.7 + 0.4 * b); out.spin[i] = 0; out.col.set([...c, show * (0.35 + 0.45 * b)], i * 4);
      }
      return local.length;
    }, { absolute: true });
  },
};

const parkBreath: Entry<ParkBreathLook> = {
  key: 'parkBreath', base: PARK_BREATH,
  async make(m, place, look) {
    const [hero, parks] = await Promise.all([heroAt(place), carParks(place)]);
    if (!hero || !parks.length) return null;
    const { d, max } = waveOf(hero, parks);
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let local: [number, number][] | null = null;
    const ground = new Float32Array(parks.length).fill(NaN);
    return new FxPointsLayer('three:park-breath', hero, parks.length, 'glow', (t, stage, out, toLocal) => {
      const L = look.current;
      if (stage.city <= 0.001) return 0;
      local ??= parks.map((p) => toLocal(p.lng, p.lat));
      const c = rgb(L.color);
      let n = 0;
      parks.forEach((p, i) => {
        const b = breathOf(d[i], max, p.ha, stage.city, t, L, GREEN_WAVE.span);
        if (b.a <= 0.001) return;
        if (Number.isNaN(ground[i])) ground[i] = m.queryTerrainElevation?.([p.lng, p.lat]) ?? 0;
        out.pos.set([local![i][0], local![i][1], ground[i] + 4], n * 3); out.size[n] = b.size; out.spin[n] = 0; out.col.set([...c, b.a], n * 4); n++;
      });
      return n;
    }, { additive: true, absolute: true });
  },
};

const parkFountain: Entry<ParkFountainLook> = {
  key: 'parkFountain', base: PARK_FOUNTAIN,
  async make(_m, place, look) {
    const hero = await heroAt(place);
    if (!hero) return null;
    const [{ FxPointsLayer }, { FxRingsLayer }] = await Promise.all([import('../three/fx-points-layer'), import('../three/fx-rings-layer')]);
    const jet = new FxPointsLayer('three:park-fountain', hero, 800, 'drop', (t, stage, out) => {
      const L = look.current;
      if (stage.hero < L.from) return 0;
      const c = rgb(L.color), on = Math.min(1, (stage.hero - L.from) / Math.max(0.01, 1 - L.from) * 2);
      let n = 0;
      for (let i = 0; i < Math.min(800, L.drops); i++) {
        const dr = dropAt(i, t, L);
        if (dr.a <= 0) continue;
        out.pos.set([dr.x, dr.y, dr.z + 0.4], n * 3); out.size[n] = L.size; out.spin[n] = 0; out.col.set([...c, dr.a * on], n * 4); n++;
      }
      return n;
    }, { additive: true });
    const basin = new FxRingsLayer('three:park-fountain-basin', hero, 4, (t, stage, out) => {
      const L = look.current;
      if (stage.hero < L.from) return 0;
      const c = rgb(L.ringColor);
      out.ring.set([0, 0, L.basin, 0.5], 0); out.col.set([...c, 0.8], 0); out.z[0] = 0;
      for (let k = 0; k < 3; k++) { const r = basinRipple(k, 3, t, L.basin); out.ring.set([0, 0, r.r, 0.25], (k + 1) * 4); out.col.set([...c, r.a], (k + 1) * 4); out.z[k + 1] = 0; }
      return 4;
    });
    return [basin, jet];
  },
};

const pondRipples: Entry<PondRipplesLook> = {
  key: 'pondRipples', base: POND_RIPPLES,
  async make(_m, place, look) {
    const hero = await heroAt(place);
    if (!hero) return null;
    const { FxRingsLayer } = await import('../three/fx-rings-layer');
    return new FxRingsLayer('three:pond-ripples', hero, 41, (t, stage, out) => {
      const L = look.current;
      if (stage.hero < L.from) return 0;
      const [ox, oy] = L.offset, on = Math.min(1, (stage.hero - L.from) / Math.max(0.01, 1 - L.from) * 2);
      out.ring.set([ox, oy, L.radius, 0.8], 0); out.col.set([...rgb(L.edgeColor), 0.9 * on], 0); out.z[0] = 0;
      const c = rgb(L.color);
      let n = 1;
      for (let k = 0; k < Math.min(40, L.drops); k++) { const r = pondRing(k, t, L); out.ring.set([ox + r.x, oy + r.y, r.r, 0.18], n * 4); out.col.set([...c, r.a * on], n * 4); out.z[n] = 0; n++; }
      return n;
    });
  },
};

const spaceDots: Entry<SpaceDotsLook> = {
  key: 'spaceDots', base: SPACE_DOTS,
  async make(m, place, look) {
    const src = place.sources?.['parking-check'] as { url?: string } | undefined;
    const fc = src?.url ? await geojsonOf(src.url) : null;
    const parks = (fc?.features ?? []).filter((f) => f.geometry?.type === 'Point').map((f) => ({ at: f.geometry.coordinates as [number, number], p: f.properties as unknown as CheckedPark }));
    const total = parks.reduce((a, x) => a + Math.max(0, Math.round(x.p.spaces)), 0);
    if (!total) return null;
    const c = parks.reduce((a, x) => [a[0] + x.at[0] / parks.length, a[1] + x.at[1] / parks.length], [0, 0]) as [number, number];
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let dots: { x: number; y: number; z: number; kind: 'ground' | 'off' | 'missing' }[] | null = null, spacing = 0, first = -1;
    return new FxPointsLayer('three:space-dots', c, total, 'dot', (t, _stage, out, toLocal) => {
      const L = look.current;
      if (!dots || spacing !== L.spacing) {
        spacing = L.spacing;
        dots = parks.flatMap((x) => { const [px, py] = toLocal(x.at[0], x.at[1]); const g = m.queryTerrainElevation?.(x.at) ?? 0; const k = spaceKind(x.p); return spaceGrid(x.p.spaces, spacing).map(([dx, dy]) => ({ x: px + dx, y: py + dy, z: g + 2, kind: k })); });
      }
      if (first < 0) first = t;
      const lit = prefersReducedMotion() ? dots.length : Math.min(dots.length, Math.floor((t - first) * L.rate));
      const col = { ground: rgb(L.ground), off: rgb(L.off), missing: rgb(L.missing) };
      dots.forEach((dd, i) => { out.pos.set([dd.x, dd.y, dd.z], i * 3); out.size[i] = L.size; out.spin[i] = 0; out.col.set([...col[dd.kind], i < lit ? 1 : 0.18], i * 4); });
      return dots.length;
    }, { absolute: true });
  },
};

const parkPaths: Entry<ParkPathsLook> = {
  key: 'parkPaths', base: PARK_PATHS,
  async make(_m, place, look) {
    const h = await heroLocal(place, (look as { src?: string }).src);
    if (!h) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let dots: ReturnType<typeof pathDots> | null = null, key = '';
    return new FxPointsLayer('three:park-paths', h.hero, 4000, 'dot', (_t, stage, out, toLocal) => {
      const L = look.current, k = `${L.paths}|${L.step}`;
      if (stage.hero <= L.from && stage.asphalt > 0.999) return 0;
      if (!dots || key !== k) { key = k; dots = pathDots(h.local(toLocal), L).slice(0, 4000); }
      const drawn = Math.max(0, Math.min(1, (stage.hero - L.from) / Math.max(0.01, L.to - L.from)));
      const c = rgb(L.color);
      let n = 0;
      for (const d of dots) { if (d.at > drawn) continue; out.pos.set([d.x, d.y, 0.8], n * 3); out.size[n] = L.size; out.spin[n] = 0; out.col.set([...c, 0.9], n * 4); n++; }
      return n;
    });
  },
};

const floatingGlyphs: Entry<FloatingGlyphsLook> = {
  key: 'floatingGlyphs', base: FLOATING_GLYPHS,
  async make(m, place, look) {
    const hero = await heroAt(place);
    if (!hero) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let g0 = NaN;
    return new FxPointsLayer('three:floating-glyphs', hero, 1000, 'glyph', (t, stage, out) => {
      const L = look.current, show = Math.min(1, stage.city * 3) * (1 - stage.square);
      if (show <= 0.001) return 0;
      if (Number.isNaN(g0)) g0 = m.queryTerrainElevation?.(hero) ?? 0;
      const c = rgb(L.color);
      const n = Math.min(1000, L.count);
      for (let i = 0; i < n; i++) { const g = glyphAt(i, t, L); out.pos.set([g.x, g.y, g0 + g.z], i * 3); out.size[i] = L.size; out.spin[i] = g.kind === 0 ? 0 : 3 + (i % 4) * 0.39; out.col.set([...c, L.opacity * g.tw * show], i * 4); }
      return n;
    }, { additive: true, absolute: true });
  },
};

const morphLeaf: Entry<MorphLeafLook> = {
  key: 'morphLeaf', base: MORPH_LEAF,
  async make(_m, place, look) {
    const h = await heroLocal(place, (look as { src?: string }).src);
    if (!h) return null;
    const { FxPointsLayer } = await import('../three/fx-points-layer');
    let from: [number, number][] | null = null, count = 0;
    return new FxPointsLayer('three:morph-leaf', h.hero, 2000, 'glow', (_t, stage, out, toLocal) => {
      const L = look.current, mo = morphAt(stage.asphalt, stage.hero);
      if (mo.a <= 0.001) return 0;
      if (!from || count !== L.count) { count = Math.min(2000, L.count); from = pointsIn(h.local(toLocal), count, 97); }
      const c = rgb(L.color);
      from.forEach(([x, y], i) => {
        const [lx, ly] = leafPoint(i, from!.length, L.length);
        out.pos.set([x + (lx - x) * mo.u, y + (ly - y) * mo.u, 1 + L.lift * mo.u], i * 3); out.size[i] = L.size; out.spin[i] = 0; out.col.set([...c, mo.a * 0.9], i * 4);
      });
      return from.length;
    }, { additive: true });
  },
};

const ENTRIES = [greenWave, haCounter, gatherSquare, parkPeople, parkBirds, parkMotes, windLeaves, sinkRipple, coolAir, placeNotes, breathingDensity, parkBreath, parkFountain, pondRipples, spaceDots, parkPaths, floatingGlyphs, morphLeaf] as unknown as Entry<{ enabled: boolean }>[];

/** Every lot-B effect on the map, as the theme's fx asks. */
export async function setParkFx(m: MLMap, place: Place, theme: Theme, before?: string) {
  let mine = live.get(m);
  if (!mine) { mine = new Map(); live.set(m, mine); }
  for (const e of ENTRIES) {
    const look = lookOf(theme, e.key, e.base);
    const has = mine.get(e.key);
    const on = look.enabled && !fxOff(e.key);
    if (has && (!on || has.place !== place.id)) { for (const l of has.layers) if (m.getLayer(l.id)) m.removeLayer(l.id); mine.delete(e.key); }
    if (!on) continue;
    const at = before && m.getLayer(before) ? before : undefined;
    const again = mine.get(e.key);
    if (again) { again.look.current = look; for (const l of again.layers) if (!m.getLayer(l.id)) m.addLayer(l, at); continue; }
    const ref = { current: look };
    const made = await e.make(m, place, ref);
    const layers = made ? (Array.isArray(made) ? made : [made]) : [];
    if (!layers.length || mine.has(e.key) || !m.getStyle()) continue;
    for (const l of layers) m.addLayer(l, at);
    mine.set(e.key, { place: place.id, layers, look: ref });
  }
}

/** The keys of the lot-B effects (the lab page's switches). */
export const PARK_FX_KEYS = () => ENTRIES.map((e) => e.key);
