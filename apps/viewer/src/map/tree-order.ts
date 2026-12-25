// The trees lit in the order they were mapped (core/tree-order.ts). Over `seconds` the mapped trees bloom by node id
// (three/tree-bloom-layer.ts, each tree a bud, leaves unfolding and a ring settling into its dot, in the theme's tree
// colour; the dots themselves come in under the leaves, core/tree-bloom.ts dotReach), slower through the year the most
// trees were mapped; the satellite-estimated crowns (od:copaci-coroane*, od:copaci-padure) come in after, faint, over
// `crowns` seconds, with no leaves (nobody mapped them); the trees' groups (low zooms) wait until the end. On the
// export's clock frame by frame, live on the browser's (from the look's arrival, so the same twice); under reduced
// motion the final state. Without the bloom layer (it failed, or `bloom` false) the dots pop in by id as before.
import type { Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { bloomPalette, bloomTiming, heroLife, holdsBloom, SWITCH_OFF } from '../core/tree-bloom';
import { idAt, onTreeOrder, publishTreeProgress, treeOrderNow, treeSeries } from '../core/tree-order';
import { crownsAlpha, crownsStart, FIRST_FADE, openingAlpha, PIN_FADE, pinAlpha, pinsOf, type Pin } from '../core/tree-light';
import type { Theme } from '../core/types';
import { nextFrame } from './frame-cap';

const TREES = ['od:copaci-glow', 'od:copaci-halo', 'od:copaci'];
const CROWNS = ['od:copaci-padure', 'od:copaci-coroane-glow', 'od:copaci-coroane'];
const GROUPS = ['od:copaci-group-glow', 'od:copaci-group-ring', 'od:copaci-group-count'];
const NODE = ['to-number', ['slice', ['get', 'id'], 2], 0];
const BLOOM_ID = 'three:tree-bloom';
/** The leaf-out's own layer when its leaves are kept: the steps after it hold it (core/tree-bloom.ts holdsBloom). */
const KEPT_ID = 'three:tree-bloom-kept';
const runs = new WeakMap<MLMap, { stop: () => void; base: Map<string, unknown> }>();
const tokens = new WeakMap<MLMap, object>();
/** The paint's own values of a run superseded before its first frame (setTreeOrderLook). */
const pending = new WeakMap<MLMap, Map<string, unknown>>();
type Bloom = import('../three/tree-bloom-layer').TreeBloomLayer;

/** The step's bloom layer gone; the kept leaf-out's too unless the step holds it. */
function dropBloom(m: MLMap, hold = false) {
  if (m.getLayer(BLOOM_ID)) m.removeLayer(BLOOM_ID);
  if (!hold && m.getLayer(KEPT_ID)) m.removeLayer(KEPT_ID);
}

/** The bloom layer for this look, above the trees (under the labels); null when it cannot be made. */
async function bloomFor(m: MLMap, look: ReturnType<typeof fxOf>['treeOrder'], birth: (rank: number) => number, before?: string, total = 0): Promise<Bloom | null> {
  // A sweep with kept leaves makes the kept layer; a step's one tree blooms over the kept leaves it holds.
  const kept = look.keep && look.seconds > 0;
  dropBloom(m, !kept && holdsBloom(look));
  const source = m.getLayer('od:copaci')?.source;
  if (!look.bloom || !source) return null;
  const hero = look.hero ? { node: look.hero.id ? Number(look.hero.id.slice(2)) : -1, near: look.hero.near, crown: look.hero.crown, peak: look.hero.peak } : undefined;
  const radial = look.order === 'radial' && look.centre ? { lng: look.centre[0], lat: look.centre[1], total } : undefined;
  try {
    const { TreeBloomLayer } = await import('../three/tree-bloom-layer');
    // The theme's tree colour, as the od:copaci layer paints it (then its halo's); none readable: the old reveal.
    const palette = bloomPalette(m.getPaintProperty('od:copaci', 'circle-color') as string) ?? bloomPalette(m.getPaintProperty('od:copaci-halo', 'circle-color') as string);
    if (!palette) return null;
    const layer = new TreeBloomLayer(source, look.ids, palette, birth, hero, radial, { keep: look.keep || !!look.hero?.keep, firstSlow: look.firstLife && look.life ? look.firstLife / look.life : 1, id: kept ? KEPT_ID : BLOOM_ID });
    if (!m.getStyle()) return null;
    m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
    // The trees are read off the drawn frame (three/tree-bloom-layer.ts scheduleBuild); the step waits for the
    // first read, so its first frame has the leaves (the export's idle waits for this).
    await layer.ready;
    return layer.ok ? layer : (dropBloom(m, !kept && holdsBloom(look)), null);
  } catch {
    dropBloom(m, !kept && holdsBloom(look));
    return null;
  }
}

/** A circle of `metres` round (lng, lat) as a GeoJSON polygon (48 sides), for a `within` filter. */
function circle(lng: number, lat: number, metres: number) {
  const k = 1 / (111320 * Math.cos((lat * Math.PI) / 180)), ring: [number, number][] = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; ring.push([lng + Math.cos(a) * metres * k, lat + (Math.sin(a) * metres) / 110540]); }
  return { type: 'Polygon', coordinates: [ring] };
}

/** The clip's first point (`first`): one tree, then its nearest mapped neighbours, nearest first, each with the
 *  seconds it comes in at; read from the loaded tiles (the same at every export: each frame waits for its tiles). */
type Pinned = Pin[];
function pinnedOf(m: MLMap, first: NonNullable<ReturnType<typeof fxOf>['treeOrder']['first']>): Pinned | null {
  const source = m.getLayer('od:copaci')?.source;
  if (!source) return null;
  const all = new Map<string, [number, number]>();
  for (const f of m.querySourceFeatures(source, { sourceLayer: 'trees' })) {
    const id = (f.properties as { id?: unknown }).id;
    if (typeof id === 'string' && f.geometry.type === 'Point' && !all.has(id)) all.set(id, f.geometry.coordinates as [number, number]);
  }
  const at = all.get(first.id);
  if (!at) return null;
  const near = Math.max(0, Math.round(first.near ?? 0));
  const k = Math.cos((at[1] * Math.PI) / 180);
  const others = [...all.entries()].filter(([id]) => id !== first.id)
    .map(([id, p]) => ({ id, d: Math.hypot((p[0] - at[0]) * k, p[1] - at[1]) }))
    .sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)).slice(0, near);
  return pinsOf(first, others.map((o) => o.id));
}

export async function setTreeOrderLook(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).treeOrder;
  const token = {};
  tokens.set(m, token);
  const prev = runs.get(m);
  prev?.stop();
  const restore = (base: Map<string, unknown>) => {
    for (const id of TREES) if (m.getLayer(id)) { m.setFilter(id, null); if (base.has(id)) m.setPaintProperty(id, 'circle-opacity', base.get(id) as never); }
    for (const id of CROWNS) if (m.getLayer(id) && base.has(id)) m.setPaintProperty(id, 'circle-opacity', base.get(id) as never);
    for (const id of GROUPS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible');
  };
  // The step before's state stays on
  // screen until this one's first frame replaces it; its paint's own values are kept as this run's base.
  const prevBase = prev?.base ?? pending.get(m) ?? null;
  if (prev) runs.delete(m);
  if (prevBase) pending.set(m, prevBase);
  if (!prevBase && look.groups !== false) for (const id of GROUPS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible');
  if (look.groups === false) for (const id of GROUPS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none');
  const sweeps = look.seconds > 0 && look.ids.length >= 2;
  // A step that only holds the crowns back for a while, or lights the first point, runs too.
  const crownsAt = crownsStart(look);
  if ((!sweeps && !look.first && !look.opening && !look.hero && crownsAt <= 0) || !m.getLayer('od:copaci')) { if (prevBase) { restore(prevBase); pending.delete(m); } dropBloom(m, holdsBloom(look)); onTreeOrder(null); publishTreeProgress(null); return; }
  const still = prefersReducedMotion() && !exporting();
  const series = treeSeries();
  // Reduced motion: the final state, no leaves to load.
  // "Your turn"'s one tree blooms on its own, even under reduced motion (its open crown is the step's still).
  const total = series?.now?.count ?? Number(series?.values[series.values.length - 1] ?? 0);
  const bloom = look.hero ? await bloomFor(m, look, () => 0, before) : still || !sweeps ? (dropBloom(m, holdsBloom(look)), null) : await bloomFor(m, look, (r) => bloomTiming(0, look, series).birth(r), before, total);
  if (tokens.get(m) !== token) return;
  const base = prevBase ? new Map(prevBase) : new Map<string, unknown>();
  if (!prevBase) for (const id of [...CROWNS, ...TREES]) if (m.getLayer(id)) base.set(id, m.getPaintProperty(id, 'circle-opacity'));
  pending.delete(m);
  let pinned: Pinned | null = null;
  const show = (s: number) => {
    const c = crownsAlpha(look, s);
    // Without a sweep every tree is in, except on the first point's own step (only it and its neighbours) and once the
    // opening's trees have gone back.
    let open = openingAlpha(look.opening, s);
    let reach = look.first || open === 0 ? -Infinity : Infinity;
    let ring: unknown = null;
    if (sweeps) {
      const t = bloomTiming(s, look, series);
      const leaves = bloom?.ok ? bloom : null;
      // The dots come in under the leaves' peak; without the leaves (or on the even pace) as the sweep reaches them.
      // The dots on the leaves' own spread ranks (no batch popping in together), else along the quantiles.
      const upTo = t.reach >= 1 ? Infinity : leaves?.idUpTo(t.reach) ?? null;
      reach = upTo ?? idAt(leaves || look.pace === 'series' ? t.reach : t.clock, look.ids);
      // The radial leaf-out: every mapped tree fades out over SWITCH_OFF, then the dots come
      // back within the circle the leaves have reached (the centre tree's, the farthest reached tree's distance).
      if (look.order === 'radial') {
        if (s < SWITCH_OFF) { const k = Math.max(0, s / SWITCH_OFF); open = 1 - k * k * (3 - 2 * k); reach = Infinity; }
        else {
          const r = t.reach >= 1 ? null : leaves?.radiusUpTo(t.reach) ?? null;
          reach = t.reach >= 1 || !leaves ? Infinity : -Infinity;
          if (r && r.metres >= 0) ring = ['within', circle(r.lng, r.lat, r.metres + 0.5)];
        }
      }
      leaves?.setSpan(t.span, t.maxBirth);
      leaves?.setProgress(t.clock);
      publishTreeProgress(t.share);
    }
    if (look.hero && bloom?.ok) { bloom.setSpan(1); bloom.setProgress(heroLife(look.hero, s)); }
    if (look.first && !pinned) pinned = pinnedOf(m, look.first);
    // The trees in: those the sweep has reached, and the pinned ones.
    const pins = pinned ?? [];
    const inIds = pins.filter((p) => pinAlpha(s, p) > 0).map((p) => p.id);
    const reached: unknown = ring ?? (Number.isFinite(reach) ? ['<=', NODE, reach] : reach > 0 ? true : false);
    const filter = look.first ? ['any', reached, ['in', ['get', 'id'], ['literal', inIds]]] : reached === true ? null : reached;
    // The pinned trees fade in, each from its moment; the others as the map draws them.
    const fading = pins.filter((p) => { const a = pinAlpha(s, p); return a > 0 && a < 1; });
    for (const id of TREES) if (m.getLayer(id)) {
      m.setFilter(id, filter as never);
      // (An opacity by zoom cannot be multiplied inside an expression: those trees come in at once.)
      const b = base.get(id), byZoom = JSON.stringify(b ?? null).includes('"zoom"');
      const paint = fading.length ? ['*', b, ['match', ['get', 'id'], ...fading.flatMap((p) => [p.id, pinAlpha(s, p)]), 1]] : b;
      if (base.has(id) && !byZoom) m.setPaintProperty(id, 'circle-opacity', (open !== null && open < 1 ? ['*', paint, open] : paint) as never);
    }
    for (const id of CROWNS) if (m.getLayer(id) && base.has(id)) m.setPaintProperty(id, 'circle-opacity', ['*', base.get(id) as never, c] as never);
    for (const id of GROUPS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', c >= 1 && look.groups !== false ? 'visible' : 'none');
  };
  const pinEnd = look.first ? Math.max((look.first.at ?? 0) + FIRST_FADE, (look.first.to ?? look.first.from ?? 0) + PIN_FADE) : 0;
  const end = Math.max(sweeps ? look.seconds + (look.start ?? 0) : 0, crownsAt === Infinity ? 0 : crownsAt + look.crowns, pinEnd, look.opening ? look.opening.hold + look.opening.back : 0, look.hero ? look.hero.at + look.hero.life : 0);
  let raf = 0, done = false;
  runs.set(m, { stop: () => { if (!done) cancelAnimationFrame(raf); done = true; onTreeOrder(null); publishTreeProgress(null); }, base });
  // The Play preview and the export hand the step's seconds over; under reduced motion the preview shows the end.
  onTreeOrder((s) => show(still ? end : s));
  // Until the export sets this step's
  // clock, nothing is shown. It showed `end` (every tree open at the closest camera) on the frames between the look and
  // the export's first frame, which no one reads: the one draw that killed the context.
  if (exporting()) { const s0 = treeOrderNow(); if (s0 !== null) show(s0); return; }
  if (still) { show(end); return; }
  const t0 = animSeconds();
  const tick = () => {
    if (done) return;
    // The Play preview drives it on the clip's clock (and holds it when paused), as the export does.
    const s = treeOrderNow() ?? animSeconds() - t0;
    show(s);
    if (s < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
}
