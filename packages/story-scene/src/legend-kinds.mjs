// SPDX-License-Identifier: Apache-2.0
// A legend's symbol follows what the map draws: a line with a line, a point with a dot, an area with a square. The
// geometry comes from the MapLibre layer's type where the entry names its layer (a module's legend item and its
// `layers`, a step key's item and its `of: "legend:<module>:<n>"`); a mark the story draws itself (a Three or custom
// layer, an effect: an `of` naming an effect's color) has no MapLibre type, so its entry declares its kind (`shape`).
// Plain data in, findings out: the app's test reads its own stories and modules, the examples' check its JSON.

/** The symbol of a geometry: "line", "point" or "area". */
export const SYMBOLS = ['line', 'point', 'area'];

const LINE = new Set(['line', 'dashed', 'dotted', 'cased']);
const POINT = new Set(['point', 'dot', 'circle', 'ring', 'rings']);
const AREA = new Set(['fill', 'square', 'hatch', 'tone']);
/** A key item's `of` naming the buildings' extrusion colors (a MapLibre fill-extrusion: an area). */
const BUILDINGS = /^(heightHue:|extrusion\.)/;

/** A layer that covers the ground (an old map, a satellite image, the relief's shading): a square is its symbol. */
const SURFACE = new Set(['raster', 'hillshade', 'color-relief', 'background']);

/** What a MapLibre layer draws: "line", "point" or "area"; null for what has no symbol of its own (a label, a raster,
 *  the relief's shading, the background, a custom layer). */
export function layerGeometry(layer) {
  switch (layer?.type) {
    case 'line': return 'line';
    case 'circle': return 'point';
    case 'symbol': return layer.layout?.['icon-image'] != null ? 'point' : null;
    case 'fill': case 'fill-extrusion': case 'heatmap': return 'area';
    default: return null;
  }
}

/** The symbol an entry asks for: its `shape` (a step key's) or its `kind` (a module legend's); none = a square.
 *  "other" for a shape that is a picture of its own (a hexagon of the board, a tree, a wind wedge). */
export function entrySymbol(it) {
  const k = it?.shape ?? it?.kind;
  if (k == null) return 'area';
  if (LINE.has(k)) return 'line';
  if (POINT.has(k)) return 'point';
  if (AREA.has(k)) return 'area';
  return 'other';
}

/** Whether the entry says its kind itself (a `shape` or a `kind`). */
export const declaresKind = (it) => it?.shape != null || it?.kind != null;

const label = (it) => (typeof it?.label === 'string' ? it.label : it?.label?.en ?? it?.label?.ro ?? '');
const findLayer = (layers, module, id) => (layers ?? []).find((l) => l?.id === id || l?.id === `${module}::${id}` || String(l?.id ?? '').endsWith(`::${id}`));

/** The geometries a module's layers draw (labels, rasters and custom layers left out). */
export function moduleGeometries(layers) {
  return [...new Set((layers ?? []).map(layerGeometry).filter(Boolean))];
}

/** The geometry a module legend item stands for: its named layers' when it names them, else the module's one
 *  geometry when all its layers draw the same; null when that cannot be told (layers of several geometries). */
export function itemGeometry(it, module, layers) {
  const named = (it?.layers ?? []).map((id) => layerGeometry(findLayer(layers, module, id))).filter(Boolean);
  if (named.length) return [...new Set(named)];
  const all = moduleGeometries(layers);
  return all.length === 1 ? all : null;
}

/**
 * The legend entries whose symbol does not follow the map.
 * `stories`: [{ id, place, steps: [{ key?: { items }, modules?: string[], fx?: object }] }];
 * `places`: { [placeId]: { layers: { [module]: layer[] }, legends: { [module]: item[] } } }.
 * Returns `fail` (an entry drawn with another geometry than its layer's, or whose geometry cannot be told, a key item naming a legend item that is not
 * there, a key item with no declared kind that names no layer or names a mark the story draws itself) and `report`
 * (kept for a caller that lists notes; nothing is put there now).
 */
export function legendKindProblems(stories, places) {
  const fail = [], report = [];
  const seenModule = new Set();
  const moduleItems = (placeId, m) => {
    const key = `${placeId}/${m}`;
    if (seenModule.has(key)) return;
    seenModule.add(key);
    const p = places[placeId], layers = p?.layers?.[m] ?? [];
    (p?.legends?.[m] ?? []).forEach((it, n) => {
      if (!it?.color) return;
      // a mark the module draws itself (`custom`): its own kind, which it must say
      if (it.custom) { if (!declaresKind(it)) fail.push(`${placeId} ${m} legend ${n} "${label(it)}": a mark the module draws itself with no declared kind`); return; }
      const sym = entrySymbol(it), geo = itemGeometry(it, m, layers);
      // several geometries and no word on which one: nobody can tell, so the entry must say it
      if (!geo && !declaresKind(it) && layers.some((l) => !SURFACE.has(l?.type))) fail.push(`${placeId} ${m} legend ${n} "${label(it)}": its module draws several geometries, or only names, and the entry names no layer and no kind`);
      if (geo && sym !== 'other' && !geo.includes(sym))
        fail.push(`${placeId} ${m} legend ${n} "${label(it)}": drawn as ${sym}, its layer draws ${geo.join(' / ')}`);
    });
  };
  for (const s of stories) {
    const p = places[s.place];
    if (!p) { fail.push(`${s.id}: no layers for its place ${s.place}`); continue; }
    s.steps.forEach((st, i) => {
      for (const m of st.modules ?? []) moduleItems(s.place, m);
      for (const m of st.fx?.stepLegend?.modules ?? []) moduleItems(s.place, m);
      (st.key?.items ?? []).forEach((it, n) => {
        if (!it?.color) return;
        const where = `${s.id} step ${i + 1} key ${n + 1} "${label(it)}"`;
        const of = typeof it.of === 'string' ? it.of : null;
        // in a step's key `square` is the access symbol (small, no outline), never an area
        if (!of && it.shape === 'square') { fail.push(`${where}: an area is kind: 'fill'; shape 'square' is the access symbol`); return; }
        const ref = of ? /^legend:([\w-]+):(\d+)$/.exec(of) : null;
        if (ref) {
          const target = p.legends?.[ref[1]]?.[Number(ref[2])];
          if (!target) { fail.push(`${where}: names ${of}, which is not in the place's legends`); return; }
          const want = entrySymbol(target), sym = entrySymbol(it);
          if (sym !== 'other' && want !== 'other' && sym !== want) fail.push(`${where}: drawn as ${sym}, the legend item it names (${of}) as ${want}`);
          return;
        }
        // the buildings' own colors (their height hue, the unknown height's): the extrusion, an area
        if (of && BUILDINGS.test(of) && !declaresKind(it)) return;
        if (of && !declaresKind(it)) { fail.push(`${where}: a mark the story draws itself (${of}) with no declared kind (shape)`); return; }
        if (!of && !declaresKind(it)) fail.push(`${where}: names no layer and declares no kind (shape), so it would be shown as a square`);
      });
    });
  }
  return { fail, report };
}

/** A story of the library's format (the examples: x-key, x-modules, x-effects, x-place) in the form above. */
export function fromLibraryStory(raw) {
  return { id: raw.id, place: raw['x-place'], steps: (raw.steps ?? []).map((st) => ({ key: st['x-key'], modules: st['x-modules'] ?? [], fx: st['x-effects'] ?? {} })) };
}
