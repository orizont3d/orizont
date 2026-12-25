// The season's base colors (core/season-paint.ts) written on the layers the style already has, on the clip's clock.
// One write per layer and property per frame, and only when its color changed (a held season writes nothing); never
// a layer added, a style set or the theme applied again. The layers' own values come back when the clip leaves.
import type { Map as MLMap } from 'maplibre-gl';
import { onSeasonPaint, seasonPaint, type SeasonPalette, type SeasonPalettes, type SeasonState } from '../core/season-paint';
import { latest } from './three-layers/road-effects';

/** A palette's token, or a match by OpenMapTiles class built from several (the water, the land use, the land cover). */
export type SeasonToken = keyof SeasonPalette | 'water' | 'landuse' | 'cover';

/** The land use classes that read as grass (the parks, the cemeteries, the pitches); the rest is the ground. */
export const GREEN_LANDUSE = ['park', 'grass', 'cemetery', 'recreation_ground', 'village_green', 'garden', 'playground', 'pitch', 'stadium', 'track'];

/** Which token paints which layer's property (the OpenMapTiles ids of the positron base, the 3D buildings' layer). */
export const SEASON_TARGETS: { match: RegExp; prop: string; token: SeasonToken }[] = [
  { match: /^background$/, prop: 'background-color', token: 'ground' },
  // Positron draws no city grass and greys the residential land over the background, so the season never
  // reached them. The residential fill takes the ground, and the ground tones' land use / land cover fills
  // (fx.groundTones, map/ground-tones.ts, on in the theme) the grass and the wood.
  { match: /^landuse_residential$/, prop: 'fill-color', token: 'ground' },
  { match: /^fx:ground-landuse$/, prop: 'fill-color', token: 'landuse' },
  { match: /^fx:ground-landcover$/, prop: 'fill-color', token: 'cover' },
  { match: /^(park|landuse_park|landcover_grass)$/, prop: 'fill-color', token: 'grass' },
  { match: /^landcover_wood$/, prop: 'fill-color', token: 'wood' },
  { match: /^water$/, prop: 'fill-color', token: 'water' },
  { match: /^waterway$/, prop: 'line-color', token: 'river' },
  { match: /^building$/, prop: 'fill-color', token: 'building' },
  { match: /^highway_path$/, prop: 'line-color', token: 'path' },
  { match: /^(highway_minor|highway_motorway_subtle|highway_major_subtle)$/, prop: 'line-color', token: 'minor' },
  { match: /^highway_(major|motorway|motorway_bridge)_inner$/, prop: 'line-color', token: 'major' },
  { match: /^highway_(major|motorway|motorway_bridge)_casing$/, prop: 'line-color', token: 'casing' },
  { match: /^od:cladiri-3d$/, prop: 'fill-extrusion-color', token: 'extrusion' },
];

/** The value a target takes: a color, or for the water polygons the lake's and the river's by OpenMapTiles class. */
export function targetValue(token: SeasonToken, p: Partial<SeasonPalette>): unknown {
  if (token === 'landuse') return p.grass && p.ground ? ['match', ['get', 'class'], GREEN_LANDUSE, p.grass, p.ground] : undefined;
  if (token === 'cover') return p.grass && p.wood ? ['match', ['get', 'class'], 'wood', p.wood, ['sand', 'rock'], p.ground ?? p.grass, p.grass] : undefined;
  if (token !== 'water') return p[token];
  if (!p.lake && !p.river) return undefined;
  return ['match', ['get', 'class'], 'river', p.river ?? p.lake!, p.lake ?? p.river!];
}

interface Held { key: string; targets: { id: string; prop: string; token: SeasonToken }[]; own: Map<string, unknown>; wrote: Map<string, string> }
const held = new WeakMap<MLMap, Held>();

/** The targets of the style as it stands (rebuilt only when the theme or the style's layers change). */
function heldOf(m: MLMap, themeId: string): Held {
  const layers = m.getStyle()!.layers;
  const key = `${themeId}|${layers.length}|${layers[layers.length - 1]?.id ?? ''}`;
  let h = held.get(m);
  if (h && h.key === key) return h;
  const targets: Held['targets'] = [];
  for (const l of layers) for (const t of SEASON_TARGETS) if (t.match.test(l.id)) targets.push({ id: l.id, prop: t.prop, token: t.token });
  // A new style or theme: its own values are the ones to give back (the old ones belonged to another style).
  h = { key, targets, own: new Map(), wrote: new Map() };
  held.set(m, h);
  return h;
}

/** Paint one frame of `s` on `m` with the theme's palettes; returns how many paint properties it wrote. */
export function paintSeason(m: MLMap, s: SeasonState | null, palettes: SeasonPalettes | undefined, themeId: string): number {
  if (!m.getStyle()) return 0;
  const h = heldOf(m, themeId);
  let writes = 0;
  if (!s || !palettes) {
    for (const [k, v] of h.own) { const [id, prop] = k.split('\u0000'); if (m.getLayer(id)) { m.setPaintProperty(id, prop as never, v as never); writes++; } }
    h.own.clear(); h.wrote.clear();
    return writes;
  }
  const p = seasonPaint(palettes, s.from, s.to, s.u);
  for (const t of h.targets) {
    const v = targetValue(t.token, p);
    if (v === undefined || !m.getLayer(t.id)) continue;
    const k = `${t.id}\u0000${t.prop}`, json = JSON.stringify(v);
    // Held, unless another hand painted over it since (the ground tones on a step's look): then written again.
    if (h.wrote.get(k) === json && JSON.stringify(m.getPaintProperty(t.id, t.prop as never)) === json) continue;
    if (!h.own.has(k)) {
      const own = m.getPaintProperty(t.id, t.prop as never);
      // An extrusion colored by data (an expression) keeps its own colors: the season paints only a single color.
      if (t.token === 'extrusion' && own !== undefined && typeof own !== 'string') continue;
      h.own.set(k, own);
    }
    m.setPaintProperty(t.id, t.prop as never, v as never);
    h.wrote.set(k, json);
    writes++;
  }
  return writes;
}

export function wireSeasonPaint(m: MLMap) {
  // The season is painted when it changes AND again when the style settles, so the layers added after the step's first
  // frame (the theme's ground tones, a module) take it too; Story's direct entry on a step got the winter of the
  // theme's base otherwise. Writes only where a value differs (paintSeason).
  let last: SeasonState | null = null;
  const paint = () => { const theme = latest(m).theme as ({ id: string; seasons?: SeasonPalettes } | undefined); return paintSeason(m, last, theme?.seasons, theme?.id ?? ''); };
  onSeasonPaint((s) => { last = s; paint(); });
  m.on('idle', () => { if (last) paint(); });
  m.on('styledata', () => { if (last) paint(); });
}
