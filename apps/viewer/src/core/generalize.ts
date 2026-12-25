// Generalization by scale. On the wide views the base stays neutral and quiet (one light building colour, no facades
// or textures), so the data and the animation read; the details come only up close. Pure.
//
// The threshold is a token of the theme (`fx.generalize.detailMinZoom`, every theme inherits it from the defaults and
// may set its own). On a step whose camera stands below it, every detail family is switched OFF: its layers are taken
// away, so nothing of it is requested or drawn (not an opacity of 0).
import type { Theme } from './types';

/** One table for every theme (a token: a theme may raise a class in `fx.generalize.layers`, the tests hold the three
 *  main themes to the same value), applied to whichever base style the theme draws on (positron, dark, liberty, bright,
 *  fiord), before the theme's own overrides. Only RAISES a layer's minzoom: a style that starts a class later keeps it. */
export interface ScaleClass {
  /** Regex on the base style's layer id. */
  match: string;
  /** The zoom the class appears at. */
  minzoom: number;
  /** Where the number comes from. */
  rule: string;
}
export const SCALE_TABLE: Record<string, ScaleClass> = {
  buildings2d: { match: '^(building|building-top)$', minzoom: 13, rule: 'CARTO 13, OMT z13' },
  buildings3d: { match: '^building-3d$', minzoom: 14, rule: 'OFM Liberty 14' },
  serviceRoads: { match: '^(road|tunnel|bridge)[_-]service[_-]track([_-]casing)?$', minzoom: 13, rule: 'Shortbread 13, Esri 13, OS 13' },
  paths: { match: '^(highway[_-]path|(road|tunnel|bridge)[_-]path(_pedestrian)?([_-]casing)?)$', minzoom: 14, rule: 'OSM Carto 13-14, CARTO / Esri / OS 15' },
  streetNamesMajor: { match: '^(highway-name-major|highway_name_other)$', minzoom: 13, rule: 'OSM Carto 13, CARTO 13' },
  streetNamesMinor: { match: '^(highway-name-minor|highway-name-path)$', minzoom: 15, rule: 'OFM 15, CARTO 15-16' },
  poi: { match: '^poi_', minzoom: 15, rule: 'CARTO 15, OMT rank at 14' },
  houseNumbers: { match: '^housenumber', minzoom: 17, rule: 'CARTO 17, VersaTiles 17' },
};

export interface GeneralizeLook {
  /** The zoom below which no detail is requested. */
  detailMinZoom: number;
  /** Zoom levels over which the map's own style layers of a detail fade in above the threshold. */
  fade: number;
  /** The one light neutral colour of the 3D buildings on a wide view, per mode (contrast 1.1-1.4 to the ground). */
  buildingColor: { light: string; dark: string };
  /** The base map's detail classes and the zoom each appears at (SCALE_TABLE). */
  layers: Record<string, ScaleClass>;
}
export const GENERALIZE: GeneralizeLook = { detailMinZoom: 16, fade: 1, buildingColor: { light: '#d6d0c6', dark: '#3b4048' }, layers: SCALE_TABLE };

/** The fx families that are DETAIL (realism, texture, single objects): off below the threshold. Data layers and the
 *  official layers are not here. */
export const DETAIL_FAMILIES = ['facadeShader', 'roofs', 'maquettes', 'paving', 'streetTrees', 'parkTrees', 'palettePerBuilding', 'cityTrees',
  'sunShadows', 'realismMax', 'facades', 'streetLamps', 'shopFronts', 'shopSigns', 'bridges', 'helipads', 'waterMirror', 'floodWater',
  'treeBalls', 'reflections', 'groundTones', 'grass', 'fogHeight', 'contactShadow'] as const;

/** A zoom token that is set must be a number in 0..24: anything else is a visible error, never a silent default. */
export class ThemeTokenError extends Error {}
const zoomToken = (v: unknown, where: string): number | undefined => {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 24) throw new ThemeTokenError(`${where} is ${JSON.stringify(v)}: a zoom 0..24 is needed`);
  return v;
};

/** A story's own say on the threshold (`generalize.detailMinZoom` in the story file), over its theme's. Unset (every
 *  story today): the theme's threshold. */
export interface StoryGeneralize { generalize?: { detailMinZoom?: number } }

/** The threshold a theme declares (its own `fx.generalize`, else the default); a story's own wins when it sets one. */
export const detailMinZoomOf = (theme: Pick<Theme, 'fx'> | undefined, story?: StoryGeneralize | null): number =>
  zoomToken(story?.generalize?.detailMinZoom, 'story generalize.detailMinZoom')
  ?? zoomToken((theme?.fx as { generalize?: Partial<GeneralizeLook> } | undefined)?.generalize?.detailMinZoom, 'theme fx.generalize.detailMinZoom')
  ?? GENERALIZE.detailMinZoom;

/** Whether a camera at `zoom` is a wide view for this theme (below its threshold). Unknown zoom: not wide. */
export const isWideView = (theme: Pick<Theme, 'fx'> | undefined, zoom: number | null | undefined, story?: StoryGeneralize | null): boolean =>
  typeof zoom === 'number' && Number.isFinite(zoom) && zoom < detailMinZoomOf(theme, story);

/** The defaults, with the classes the theme raises (`fx.generalize.layers.<class>.minzoom`). A class with no usable
 *  minzoom throws (ThemeTokenError). */
export function scaleClassesOf(theme: Pick<Theme, 'fx'> | undefined): Record<string, ScaleClass> {
  const own = ((theme?.fx as { generalize?: { layers?: Record<string, Partial<ScaleClass>> } } | undefined)?.generalize?.layers) ?? {};
  const out: Record<string, ScaleClass> = {};
  for (const k of new Set([...Object.keys(SCALE_TABLE), ...Object.keys(own)])) {
    const c = { ...SCALE_TABLE[k], ...own[k] } as ScaleClass;
    if (zoomToken(c.minzoom, `fx.generalize.layers.${k}.minzoom`) === undefined || typeof c.match !== 'string') throw new ThemeTokenError(`fx.generalize.layers.${k} needs a match and a minzoom`);
    out[k] = c;
  }
  return out;
}

/** The opacity paint properties a layer type fades in with. */
const OPACITY: Record<string, string[]> = { fill: ['fill-opacity'], line: ['line-opacity'], symbol: ['text-opacity', 'icon-opacity'], 'fill-extrusion': ['fill-extrusion-opacity'] };
type LayerLike = { id: string; type: string; minzoom?: number; paint?: Record<string, unknown> };
type ScaleRule = { match: string; paint: Record<string, unknown>; minzoom: number };

/** For every layer of a detail class that starts below the class's zoom, a rule (the shape of `basemap.overrides`) that
 *  raises its minzoom and, when its opacity is a plain number (or unset), fades it in over `fade` zoom levels from
 *  there. Applied BEFORE the theme's own overrides (core/style-compose.ts, map/streets.ts), so a theme can still raise
 *  a class further. Pure. */
export function scaleRules(layers: readonly LayerLike[], theme: Pick<Theme, 'fx'> | undefined): ScaleRule[] {
  const classes = Object.values(scaleClassesOf(theme)).map((c) => ({ ...c, re: new RegExp(c.match) }));
  const fadeTok = (theme?.fx as { generalize?: Partial<GeneralizeLook> } | undefined)?.generalize?.fade;
  const fade = typeof fadeTok === 'number' && fadeTok >= 0 ? fadeTok : GENERALIZE.fade;
  const out: ScaleRule[] = [];
  for (const l of layers) {
    const c = classes.find((x) => x.re.test(l.id));
    if (!c || (l.minzoom ?? 0) >= c.minzoom) continue;
    const paint: Record<string, unknown> = {};
    if (fade > 0) for (const p of OPACITY[l.type] ?? []) {
      const v = l.paint?.[p] ?? 1;
      if (typeof v === 'number') paint[p] = ['interpolate', ['linear'], ['zoom'], c.minzoom, 0, c.minzoom + fade, v];
    }
    out.push({ match: `^${l.id.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}$`, paint, minzoom: c.minzoom });
  }
  return out;
}

/** The theme for a step whose camera stands at `zoom`: unchanged up close; on a wide view every detail family off, the
 *  detail level schematic, no lit windows, no furniture or crossings. A story may set its own threshold (StoryGeneralize). */
export function generalizeTheme<T extends Theme>(theme: T, zoom: number | null | undefined, story?: StoryGeneralize | null): T {
  if (!isWideView(theme, zoom, story)) return theme;
  // The 3D buildings one neutral colour on a wide view (no height ramp, no colour per building)
  const ext = ((theme.fx as { extrusion?: Record<string, unknown> } | undefined)?.extrusion) ?? {};
  const tok = (theme.fx as { generalize?: Partial<GeneralizeLook> } | undefined)?.generalize?.buildingColor ?? GENERALIZE.buildingColor;
  const color = (theme as { mode?: string }).mode === 'dark' ? tok.dark : tok.light;
  const off: Record<string, unknown> = { detail: 'schematic', windowLights: 'off', furniture: false, crossings: false, extrusion: { ...ext, mode: 'mono', color }, clouds: { ...(((theme.fx as { clouds?: Record<string, unknown> } | undefined)?.clouds) ?? {}), mode: 'off' } };   // No clouds, fog or cloud shadows below the threshold
  for (const f of DETAIL_FAMILIES) off[f] = { enabled: false };
  return { ...theme, fx: { ...(theme.fx ?? {}), ...off } } as T;
}
