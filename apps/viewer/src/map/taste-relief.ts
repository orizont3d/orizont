// One layer per content, kept hidden between the steps of a clip that show it again:
//  - `density`: the food places' kernel density as terraces, with the grains (data/<place>/dish-places.geojson);
//  - `walk`: the minutes on foot to food as terraces (core/walk-relief.ts, data/<place>/food-access.geojson);
//  - `districts`: the districts as painted patches with their rate (map/taste-sheet.ts, the manifest's series);
//  - `grains`: the places as grains on the base map, no board (the density layer with its block hidden).
// Everything is computed here once per place and look, in the browser, from the files themselves. On the clip's clock
// frame by frame (the Play preview and the export, core/video-timeline/taste-relief-at.ts), live on the seconds since
// the step's arrival; under reduced motion (live only) the standing board at once, nothing moves.
import type { Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { placesFromGeoJson, type DishPlace } from '../core/dish-morph';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { sideDishesFx } from '../core/side-dishes';
import { groundReader } from '../core/sight-profile';
import { cropGrid, reliefBase, onTasteReliefClock, tasteGrid, tasteReliefClock, tasteReliefEnd, tasteReliefLook, tasteReliefState, type TasteGrid, type TasteReliefLook } from '../core/taste-relief';
import { envLevels, roomLook, tableFrame, type EnvLevels, type TableFrame } from '../core/taste-scene';
import { bakeWindowView, windowViewLook, type WindowPanorama, type WindowViewLook } from '../core/window-view';
import type { Lang, Place, Theme } from '../core/types';
import { walkField, walkSamples } from '../core/walk-relief';
import { keptForLater } from './clip-plan';
import { nextFrame } from './frame-cap';
import { paintSheet, ringsOf, type SheetDistrict } from './taste-sheet';

/** The layers' ids: the density's (also the grains alone), the walk's, the districts'. */
export const TASTE_RELIEF_LAYER = 'three:taste-relief';
export const reliefLayerId = (content: TasteReliefLook['content']) => (content === 'cabbage' ? `${TASTE_RELIEF_LAYER}-cabbage` : content === 'walk' ? `${TASTE_RELIEF_LAYER}-walk` : content === 'districts' ? `${TASTE_RELIEF_LAYER}-districts` : TASTE_RELIEF_LAYER);
const IDS = [TASTE_RELIEF_LAYER, `${TASTE_RELIEF_LAYER}-walk`, `${TASTE_RELIEF_LAYER}-districts`, `${TASTE_RELIEF_LAYER}-cabbage`];
type Layer = import('../three/taste-relief-layer').TasteReliefLayer;
interface Held { layer: Layer; gridKey: string; key: string; arrival: number; sheetKey: string }
const layers = new WeakMap<MLMap, Map<string, Held>>();
const runs = new WeakMap<MLMap, () => void>();
const tokens = new WeakMap<MLMap, object>();
const files = new Map<string, Promise<unknown>>();
const grids = new Map<string, TasteGrid | null>();
/** The room of the cabbage's plate: Poly Haven "Comfy Cafe" (Sergej Majboroda, CC0; public/textures/CREDITS.md). */
export const TASTE_ROOM_HDR = 'textures/day23/comfy_cafe_2k.hdr';
let room: Promise<EnvLevels | null> | undefined;
/** The room's HDRI as two small prefiltered maps (core/taste-scene.ts envLevels), read and filtered once on the CPU;
 *  null when the file is missing or is not a panorama: the plate keeps the even studio (never a guessed light). */
function roomEnv(): Promise<EnvLevels | null> {
  room ??= (async () => {
    const [res, { HDRLoader }, { FloatType }] = await Promise.all([fetch(`${import.meta.env.BASE_URL}${TASTE_ROOM_HDR}`), import('three/examples/jsm/loaders/HDRLoader.js'), import('three')]);
    if (!res.ok) return null;
    const hdr = new HDRLoader().setDataType(FloatType).parse(await res.arrayBuffer()) as { data: Float32Array; width: number; height: number };
    return envLevels(hdr.data, hdr.width, hdr.height);
  })().catch((e) => { console.info('taste relief: the room HDRI was not read, the plate keeps the even studio', e); return null; });
  return room;
}

/** The landscape behind the room's window (core/window-view.ts), baked once per place and view: the relief from the
 *  place's own terrain tiles (zoom 10, about 100 m a pixel: the facets are larger), the sky drawn. When the tiles are
 *  not read: the drawn sky alone (never a guessed hill). */
const views = new Map<string, Promise<WindowPanorama>>();
function windowView(place: Place, v: WindowViewLook): Promise<WindowPanorama> {
  const key = `${place.id}:${JSON.stringify(v)}`;
  let p = views.get(key);
  if (!p) {
    const terrain = place.sources.terrain, kx = 111_320 * Math.cos((v.eye[1] * Math.PI) / 180), dx = (v.reach + 2 * v.cell) / kx, dy = (v.reach + 2 * v.cell) / 110_574;
    p = (terrain?.kind === 'raster-dem' ? groundReader(terrain.url, 10)([v.eye[0] - dx, v.eye[1] - dy], [v.eye[0] + dx, v.eye[1] + dy]).catch(() => null) : Promise.resolve(null)).then((read) => {
      const pano = bakeWindowView(read, v);
      console.info(`taste relief: the window's landscape ${pano.relief ? `baked from the terrain (eye ${v.eye.join(', ')}, looking ${v.look} degrees, heights x ${v.exaggeration}, drawn sky)` : 'has NO relief (the terrain was not read): the drawn sky alone'}`);
      return pano;
    });
    views.set(key, p);
  }
  return p;
}

/** What else stands on the table (the other props of the scene): each maker is called with the layer's table group
 *  and its frame when the cabbage's layer is made, and again when it is made anew; it mounts its objects on the group
 *  (`layer.sceneGroup()`: x right along the wall, y toward the wall, z up, one unit = the map disc's radius, the origin
 *  the plate's center on the table's top). `id` replaces an earlier maker of the same name. */
type TableMaker = (group: import('three').Group, frame: TableFrame, lang: Lang) => void;
const makers = new Map<string, TableMaker>();
const mounted = new WeakMap<object, Set<string>>();
export function onTasteTable(id: string, make: TableMaker | null) { if (make) makers.set(id, make); else makers.delete(id); }
function mountTable(layer: Layer, lang: Lang) {
  let done = mounted.get(layer);
  if (!done) { done = new Set(); mounted.set(layer, done); }
  for (const [id, make] of makers) { if (done.has(id)) continue; done.add(id); try { make(layer.sceneGroup(), layer.tableFrame(), lang); } catch (e) { console.info(`taste relief: the table's ${id} was not mounted`, e); } }
}
/** The table's frame of a step's look (for placing things before the layer exists). */
export const tasteTableFrame = (theme: Theme): TableFrame => { const fx = fxOf(theme).tasteRelief as { scene?: unknown }; return tableFrame(tasteReliefLook({ tasteRelief: fx }), roomLook(fx.scene)); };

/** No place of interest of the base map is drawn over the dish. While a cabbage step with its plate is shown (the clip
 *  and the Story alike), the base map's POI and airport symbols and the place's landmarks are drawn at no opacity
 *  (their own values come back with the next step that is not the plate); the streets, the water and the district names
 *  stay. By opacity, not visibility: the clip's own declutter (map/clip-declutter.ts) keeps and gives back the layers'
 *  visibility, and the two must not undo each other. */
const PLATE_POI = ['poi', 'aerodrome_label'];
const poiKept = new WeakMap<MLMap, Map<string, [unknown, unknown]>>();
export const isPlatePoi = (l: { id: string; type: string; 'source-layer'?: unknown }) => l.type === 'symbol' && (l.id === 'fx:landmarks' || PLATE_POI.includes(String(l['source-layer'] ?? '')));
export function plateQuiet(m: MLMap, on: boolean) {
  const style = m.getStyle();
  if (!style) return;
  let own = poiKept.get(m);
  if (!own) { own = new Map(); poiKept.set(m, own); }
  for (const l of style.layers as { id: string; type: string; 'source-layer'?: unknown }[]) {
    if (!isPlatePoi(l)) continue;
    try {
      if (on) {
        if (!own.has(l.id)) own.set(l.id, [m.getPaintProperty(l.id, 'icon-opacity'), m.getPaintProperty(l.id, 'text-opacity')]);
        m.setPaintProperty(l.id, 'icon-opacity', 0); m.setPaintProperty(l.id, 'text-opacity', 0);
      } else if (own.has(l.id)) {
        const [icon, text] = own.get(l.id)!;
        m.setPaintProperty(l.id, 'icon-opacity', icon as never); m.setPaintProperty(l.id, 'text-opacity', text as never); own.delete(l.id);
      }
    } catch (e) { console.info(`taste relief: the plate could not quiet ${l.id}`, e); }
  }
}

/** A file of the place's data folder, read once; null when it is missing or cannot be read. */
function fileOf(place: Place, name: string, source?: string): Promise<unknown> {
  const url = (source && (place.sources as Record<string, { url?: string } | undefined> | undefined)?.[source]?.url) || `data/${place.id}/${name}`;
  let p = files.get(url);
  if (!p) { p = fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => { files.delete(url); return null; }); files.set(url, p); }
  return p;
}
const held = (m: MLMap) => { let h = layers.get(m); if (!h) { h = new Map(); layers.set(m, h); } return h; };

/** Hides (a later step of the clip shows it again) or removes every board but `keep`. */
function quiet(m: MLMap, keep?: string) {
  const later = keptForLater('tasteRelief');
  for (const id of IDS) {
    if (id === keep || !m.getLayer(id)) continue;
    if (later) { if (m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none'); }
    else { m.removeLayer(id); held(m).delete(id); }
    onTasteReliefClock(null, id);
  }
}

type Fc = { features?: { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> | null }[] } | null;
/** The painted sheet of a board: its block's box, the districts, the water; in the `districts` mode the manifest's series. */
async function sheetOf(place: Place, grid: TasteGrid, look: TasteReliefLook, lang: Lang): Promise<HTMLCanvasElement | null> {
  const [dj, lakes, rivers, manifest] = await Promise.all([fileOf(place, 'districts.geojson', 'districts'), fileOf(place, 'relief-lakes.geojson'), fileOf(place, 'rivers-context.geojson'), look.content === 'districts' ? fileOf(place, 'manifest.json') : null]) as [Fc, Fc, Fc, Record<string, { series?: { id: string; x?: string[]; values?: number[] }[] }> | null];
  const districts: SheetDistrict[] = (dj?.features ?? []).map((f) => ({ name: String(f.properties?.name ?? ''), polygons: ringsOf(f.geometry) })).filter((d) => d.name && d.polygons.length);
  let rates: { values: Map<string, number>; breaks: number[]; ramp: string[] } | undefined;
  if (look.content === 'districts') {
    const [layer, id] = look.series.split('.'), series = manifest?.[layer]?.series?.find((x) => x.id === id);
    // no series, no patches: the districts stay hatched (never a guessed rate)
    rates = { values: new Map((series?.x ?? []).map((name, i) => [name, series!.values![i]] as [string, number]).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))), breaks: look.breaks, ramp: look.ramp };
    if (!series) console.info(`taste relief: no series ${look.series} in the manifest, the districts are hatched`);
  }
  const w = grid.origin[0], s = grid.origin[1];
  return paintSheet({ bbox: [w, s, w + ((grid.cols - 1) * grid.cell) / grid.kx, s + ((grid.rows - 1) * grid.cell) / grid.ky], paper: look.paper, ink: look.ink, districts, lakes: (lakes?.features ?? []).flatMap((f) => ringsOf(f.geometry)), rivers: (rivers?.features ?? []).flatMap((f) => ringsOf(f.geometry)), rates, lang });
}

export async function setTasteRelief(m: MLMap, place: Place, theme: Theme, before?: string, lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en') {
  const look = tasteReliefLook({ tasteRelief: fxOf(theme).tasteRelief });
  // the room around the plate and the view behind its window (`fx.tasteRelief.scene`, core/taste-scene.ts TASTE_ROOM)
  const scene = roomLook((fxOf(theme).tasteRelief as { scene?: unknown }).scene), view = windowViewLook(scene.view);
  const token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  const onPlateStep = look.enabled && look.content === 'cabbage' && look.plate;
  plateQuiet(m, onPlateStep);
  if (!look.enabled) { quiet(m); return; }
  const id = reliefLayerId(look.content);
  const places = placesFromGeoJson(await fileOf(place, 'dish-places.geojson', 'dish-places')) as DishPlace[];
  const walk = look.content === 'walk' ? walkSamples(await fileOf(place, 'food-access.geojson', 'food-access')) : [];
  // the room is read before the plate is drawn (the export's first frame already has it)
  const onPlate = look.content === 'cabbage' && look.plate;
  // (the landscape only for a window that is seen: `scene.windowSeen`; the menu card's module with the plate)
  const [env, pano, menu] = await Promise.all([onPlate && look.env ? roomEnv() : null, onPlate && look.wall && scene.windowSeen && view.enabled ? windowView(place, view) : null,
    onPlate && scene.menu.enabled ? import('../three/menu-card').catch((e) => { console.info('taste relief: the menu card was not read', e); return null; }) : null]);
  if (tokens.get(m) !== token || !m.getStyle()) return;
  // the grains alone need no surface: a coarse grid, never drawn; the cabbage is a surface on the map (no board), cut to its block
  const block = look.board || look.content === 'cabbage';
  const cell = block ? look.cell : 200;
  const gridKey = [place.id, look.content === 'walk' ? 'walk' : 'density', cell, look.sigma, block ? [look.center, look.blockW, look.blockH, look.relief] : 'all', look.content === 'walk' ? [look.height, look.breaks, look.coverage] : ''].join(':');
  if (!grids.has(gridKey)) {
    const full = look.content === 'walk' ? walkField(walk, { cell, sigma: look.sigma, height: look.height, breaks: look.breaks, coverage: look.coverage }) : tasteGrid(places, { cell, sigma: look.sigma });
    grids.set(gridKey, full && block ? cropGrid(full, look.center ?? full.peak, look.blockW / 2, look.blockH / 2) : full);
  }
  let grid = grids.get(gridKey) ?? null;
  // the real ground under the board (the place's Terrarium tiles, core/sight-profile.ts groundReader), read once per block;
  // the board is not drawn before the tiles are in, and stays flat, whole, when one of them cannot be read (null over wrong)
  const terrain = place.sources.terrain;
  if (grid && block && look.relief > 0 && !grid.base && terrain?.kind === 'raster-dem' && !grids.has(`${gridKey}:relief-tried`)) {
    const g0 = grid, east = g0.origin[0] + ((g0.cols - 1) * g0.cell) / g0.kx, north = g0.origin[1] + ((g0.rows - 1) * g0.cell) / g0.ky;
    const read = await groundReader(terrain.url, 12)([g0.origin[0], g0.origin[1]], [east, north]).catch(() => null);
    if (tokens.get(m) !== token || !m.getStyle()) return;
    grids.set(`${gridKey}:relief-tried`, null);
    const elevation = new Float32Array(g0.cols * g0.rows);
    if (read) for (let y = 0; y < g0.rows; y++) for (let x = 0; x < g0.cols; x++) elevation[y * g0.cols + x] = read(g0.origin[0] + (x * g0.cell) / g0.kx, g0.origin[1] + (y * g0.cell) / g0.ky);
    const base = read ? reliefBase(elevation, look.relief) : null;
    if (base) { grid = { ...g0, base }; grids.set(gridKey, grid); }
    console.info(`taste relief: the ground under the board ${base ? `read (exaggerated ${look.relief} times, ${Math.round(base.reduce((hi, v) => Math.max(hi, v), 0) / look.relief)} m between its lowest and highest point)` : 'NOT read, the board stays flat'}`);
  }
  // one line in the console, so a board that does not show can be told apart from one that is not there
  console.info(`taste relief (${look.content}): ${place.id}, ${look.content === 'walk' ? `${walk.length} samples` : `${places.length} places`}, grid ${grid ? `${grid.cols}x${grid.rows} at ${grid.cell} m, sigma ${grid.sigma} m, max ${grid.max.toFixed(1)}` : 'MISSING'}, height ${look.height} m, plinth ${look.board ? look.plinth : 'none'}`);
  if (!grid) { quiet(m); return; }
  quiet(m, id);
  const key = JSON.stringify([gridKey, theme.id, look, scene]);
  let has = held(m).get(id);
  if (has && has.gridKey !== gridKey) { if (m.getLayer(id)) m.removeLayer(id); held(m).delete(id); has = undefined; }
  const hidden = !m.getLayer(id) || m.getLayoutProperty(id, 'visibility') === 'none';
  // the step's arrival: a new look, or the layer coming back, starts the sequence again; the same look again does not
  const arrival = has && has.key === key && !hidden ? has.arrival : animSeconds();
  // the board covers the base map and its labels: over everything; the grains alone go under the labels
  // (the cabbage is on the map but over its labels: no street or district name is printed across a leaf; the names around it stay)
  const under = look.board || look.content === 'cabbage' ? undefined : before && m.getLayer(before) ? before : undefined;
  let layer: Layer;
  try {
    if (has) {
      layer = has.layer;
      layer.setLang(lang); layer.setLook(look);
      if (!m.getLayer(id)) m.addLayer(layer, under); else { m.moveLayer(id, under); if (hidden) m.setLayoutProperty(id, 'visibility', 'visible'); }
    } else {
      const { TasteReliefLayer } = await import('../three/taste-relief-layer');
      if (tokens.get(m) !== token || held(m).get(id) || !m.getStyle()) return;
      layer = new TasteReliefLayer(id, grid, look.content === 'density' || look.content === 'grains' || look.content === 'cabbage' ? places : [], look, lang);
      m.addLayer(layer, under);
    }
  } catch (e) { console.info('taste relief: not drawn', e); quiet(m); return; }
  if (env) layer.setEnv(env);
  layer.setRoom(scene, view);
  if (onPlate) { layer.setWindowView(pano); mountTable(layer, lang); }
  layer.setMenu(onPlate && menu ? menu.buildMenuCard : null);
  if (look.content === 'cabbage') {
    // the side dishes of the step (`fx.sideDishes`), and the density's peak as the manifest states it (the flag's place)
    const all = fxOf(theme) as unknown as { sideDishes?: unknown };
    const dishes = all.sideDishes ?? (theme.fx as { sideDishes?: unknown } | undefined)?.sideDishes;
    // `standing: true`: the saucers already on the table at the step's first frame (the steps after the one they arrive on)
    layer.setDishes(onPlate ? sideDishesFx(dishes) : null, (dishes as { standing?: unknown } | null | undefined)?.standing === true);
    void fileOf(place, 'manifest.json').then((mf) => {
      const st = (mf as Record<string, { stats?: { peak_lng?: number; peak_lat?: number } } | undefined> | null)?.['dish-places']?.stats;
      if (held(m).get(id)?.layer === layer && st && Number.isFinite(st.peak_lng) && Number.isFinite(st.peak_lat)) layer.setPeak([st.peak_lng as number, st.peak_lat as number]);
    });
  }
  const sheetKey = look.board ? `${look.content === 'districts' ? `${look.series}:${look.breaks}:${look.ramp}` : 'base'}:${lang}` : '';
  const now: Held = { layer, gridKey, key, arrival, sheetKey: has?.sheetKey ?? '' };
  held(m).set(id, now);
  if (sheetKey && now.sheetKey !== sheetKey) void sheetOf(place, grid, look, lang).then((canvas) => { if (held(m).get(id) === now) { layer.setSheet(canvas); now.sheetKey = sheetKey; } });
  // (again once the layer is in: a landmark layer added since is quieted too)
  plateQuiet(m, onPlateStep);
  const end = tasteReliefEnd(look);
  // an export always moves (its frames are the clip); live, the visitor's reduced motion gives the end state
  const still = prefersReducedMotion() && !exporting();
  const show = (u: number) => layer.set(tasteReliefState(look, u, still));
  onTasteReliefClock((u) => show(u), id);
  if (exporting()) { show(tasteReliefClock() ?? end); return; }
  if (still) { show(end); return; }
  let raf = 0, done = false;
  const tick = () => {
    if (done) return;
    // the Play preview drives it on the clip's clock (and holds it when paused), as the export does
    const u = tasteReliefClock() ?? animSeconds() - arrival;
    show(u);
    if (tasteReliefClock() !== null || u < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}
