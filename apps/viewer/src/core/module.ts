// The module contract (modules/README.md). A module is one layer that answers one question, and always has a list view.
import type { LayerSpecification, MapGeoJSONFeature } from 'maplibre-gl';
import type { Lang, Place, PlaceType, Theme } from './types';
import { inProfile, PROFILE, type Profile } from './profile';
import { sourceShown } from '@orizont3d/data/data';
import { flaggedModuleIds } from '@orizont3d/data/flagged-modules';
import type { EngineId } from './engine';

/** Modules live outside apps/viewer/ and import map types only from here. */
export type Feature = MapGeoJSONFeature;
export type Layer = LayerSpecification;

export type Row = { id: string } & Record<string, string | number | null>;

export interface Column { key: string; label: Record<Lang, string>; format?: 'number' | 'year' | 'm' | 'cm' }

export interface ListViewSpec { /** The rows carry `lng` and `lat`; the table adds a button per row that opens the sky of that spot. */ skyFromRows?: boolean; caption: Record<Lang, string>; columns: Column[]; rows: Row[]; /** A trend line per row (by row id) as one more column of the table, with its numbers said as text. */ spark?: import('./unit-spark').SparkSpec }

export interface Stat { label: Record<Lang, string>; value: number | string | null; unit?: string }

export interface LegendItem { label: Record<Lang, string>; color: string; /** How to draw the swatch; inferred from the layers when absent. */ kind?: 'line' | 'dashed' | 'dotted' | 'point' | 'fill' | 'cased'; /** The line's dark edge, the light color dashed over it (a striped line, as the hatched bars) */ edge?: string; /** The module's layers the swatch stands for, widest first (a glow, a halo, a core): the clip's legend draws it from their live paint, never a fixed colour. */ layers?: string[];
  /** A mark the module draws itself (a Three or canvas layer, not one of its MapLibre layers): its `kind` is then the
   *  entry's own, never inferred (packages/story-scene/src/legend-kinds.mjs). */ custom?: boolean }

export interface OdModule {
  id: string;
  /** The engine the module belongs to (core/engine.ts): the pillar's question it answers. */
  engine: EngineId;
  /** Modules of the same group draw the same objects; only one of them is on at a time. */
  group?: string;
  title: Record<Lang, string>;
  /** The question a resident would ask (ZoLa style). */
  question: Record<Lang, string>;
  appliesTo: PlaceType[];
  /** Source ids from place.json; a place without them does not offer the module. */
  requires: string[];
  /** Source ids used when the place has them; layers on a missing optional source are skipped. */
  optional?: string[];
  /** The per-neighbourhood metric (from subunits-stats.json) shown in the neighbourhood labels and the ranking. */
  subunit?: { metric: string; label: Record<Lang, string>; unit?: string; /** A change: positive values carry a + sign ("+38%"). */ signed?: boolean;
    /** A count: ranked by its density (per km2 of the neighbourhood), the count beside it, so a large neighbourhood does not
     *  win by its size alone (the course audit, G12). */ perKm2?: boolean;
    /** What a count counts, in each language ("trees", "copaci"): the label reads "2,819.6 trees / km² (6,657
     *  trees)", never a bare number. */ noun?: Record<Lang, string> };
  /** The per-neighbourhood numbers (from subunits-stats.json) as one table of every neighbourhood, with these columns;
   *  the ranking above it keeps `subunit`'s metric. */
  unitTable?: { caption: Record<Lang, string>; columns: { metric: string; label: Record<Lang, string> }[] };
  /** Form 3 of the chart study: two moments of a metric per neighbourhood (from subunits-stats.json) joined by a line. */
  slope?: { from: string; to: string; moments: [string, string]; label: Record<Lang, string>; unit?: string };
  /** The data profiles the module belongs to: a module on mixed licences in the public lab and its open-only twin in
   *  the commercial build never show together. Absent = every profile its sources allow. */
  profiles?: Profile[];
  /** A card of what the layer is NOT, shown near the top of the inspector and read by screen readers. */
  notice?: Record<Lang, string>;
  /** Why the layer is held back while one of its sources is at level D (licence not confirmed), said where the layer is
   *  missing; the panel does not offer it until the level changes (core/layer-data.ts splitByLicence). */
  heldBack?: Record<Lang, string>;
  /** One short line the clip's cartouche carries when the layer is in it (a layer about people says what it does not
   *  show of them). */
  cartoucheNote?: Record<Lang, string>;
  /** The full list beside the map: a JSON array next to the module's first source (`file`), every object including
   *  those not drawn; `row` turns one item into the table's row. */
  fullList?: { file: string; caption: Record<Lang, string>; columns: Column[]; row: (item: Record<string, string | number | boolean | null>, lang: Lang) => Record<string, string | number | boolean | null> };
  /** Keys from place.credits shown with the module. */
  credits: (place: Place) => string[];
  /** Time in epochs: the layer can be cut at a year (`field` <= epoch; objects without the field stay), with these stops. */
  epochs?: { field: string; values: number[]; label: Record<Lang, string>; /** The eras' first years for the reveal's colours (the theme's ramp, one per era); absent = one colour. */ eras?: number[];
    /** The epochs are spans, not years (GHSL's): a counter over them shows each one's range, with this note under it.
 */ note?: Record<Lang, string> };
  /** Sub-views: the same layer showing another variable (hexagons by trees / services / buildings). */
  variants?: { id: string; label: Record<Lang, string> }[];
  layers: (theme: Theme, variant?: string) => LayerSpecification[];
  /** Vertical exaggeration of the 3D terrain this module turns on (needs a raster-dem source named `terrain`). */
  terrain?: number;
  /** What the layer cannot tell (N1 provenance card): its known gaps, one or two sentences. */
  limits?: Record<Lang, string>;
  /** A model, not a measurement (N15): what it leaves out, what it estimates, that it is not official; three sentences. */
  simulation?: Record<Lang, [string, string, string]>;
  /** What the layer is, said in its switch (core/layer-status.ts): 'official' (an authority's own data),
   *  'modeled' (estimated from other data), 'drawn' (a cartographer's drawing). Absent = read from `simulation`
   *  (modeled) or not said at all; never guessed. */
  status?: 'official' | 'modeled' | 'drawn';
  /** How certain the layer is on the four steps of core/certainty.ts; left out = near certain, or more than likely
   *  for a model. */
  /** A helper layer (the UAT boundaries): drawn with the step's modules but never the module whose panel, legend and
   * tab are shown (the step's main module is). */
  helper?: boolean;
  certainty?: 'near' | 'likely' | 'foreseeable' | 'hypothetical';
  /** A Three effect the module brings to the map while it is on: `trails` (M4) = the day's tracks as light trails on
   *  the clock; `arcs` = the module's lines raised into arcs with a bright head running along them; `indoor` = the
   *  floors' outlines stacked in 3D, the sub-view's floor standing out. */
  effect?: 'trails' | 'arcs' | 'indoor';
  /** The module's source is a JSON of its own kind, turned into a GeoJSON source by the app (`loader.kind` names the
   *  reader in core/loaders.ts); the recorded day follows the clock's date. */
  loader?: { kind: 'flights' };
  /** How the picture is made, shown as a strip of cumulative steps (N10): `terrain` = one real terrain tile of the place
   *  as heights, + the theme's colour ramp, + the hillshade of the hour; the captions name the steps. */
  recipe?: { kind: 'terrain'; caption: Record<Lang, string>; steps: [Record<Lang, string>, Record<Lang, string>, Record<Lang, string>] };
  /** `place`: a legend may name what only that place has (the trees' canopy and its forests); without it, the generic one. */
  legend: (theme: Theme, variant?: string, place?: Place) => LegendItem[];
  /** Turns the features drawn on screen into one row per object. */
  rows: (features: Feature[]) => Row[];
  /** Required: the same information as a table (accessibility). */
  listView: (rows: Row[], lang: Lang) => ListViewSpec;
  /** The numbers of the rows in view; `variant` is the view shown (e.g. the crossing a click picked). */
  stats: (rows: Row[], variant?: string) => Stat[];
  /** A layer whose objects are not what a reader counts (Sight: one polygon per viewpoint, "1" said nothing). false:
   *  no counter beside it in the layer list and no "visible area" count cards in the inspector. */
  counted?: false;
  /** A selected cell (a click on the map, or a row of the list) can open the sky dialog at its location. */
  skyFromCells?: boolean;
  /** The inspector's city card from the manifest, instead of the layer's feature count; null hides the card. */
  headline?: (total: import('@orizont3d/data/manifest').LayerManifest) => Stat | null;
  /** The share of each class among the rows in view: one stacked bar in the inspector. */
  distribution?: (rows: Row[], theme: Theme, lang: Lang) => { label: string; value: number; color: string }[];
  /** A continuous scale with ticks and a unit, drawn as a gradient legend. */
  gradient?: (theme: Theme) => { colors: string[]; ticks: string[]; unit?: string };
  /** A source whose outlines have a city-wide summary next to them (<url>.json, core/knots.ts): the panel shows it as
   *  linked bars and a table, lit together with the outlines on the map. */
  knots?: { source: string; kinds: { key: string; label: Record<Lang, string>; color: string }[] };
  /** A click on one of the module's features picks a view of it (the module's variant): `layer` is the id of the
   *  layer to click, `variant` reads the feature's properties; a click elsewhere on the map goes back to the default. */
  pick?: { layer: string; variant: (props: Record<string, unknown>) => string | undefined; picked: (variant?: string) => boolean };
  /** The same choice from the keyboard: the rows in view as options (value = the variant a click would pick). */
  pickList?: (rows: Row[], lang: Lang) => { value: string; label: string }[];
  /** Short text for the post and for screen readers, written from the numbers. */
  story: (stats: Stat[], place: Place, lang: Lang, variant?: string) => string;
}

/** Modules a place can offer: listed in place.json, with every required source present, and allowed by the build's
 *  data profile. */
/** A module the place can draw: its kind of place, every source it requires shown, and allowed in the profile. */
export const usableModule = (m: OdModule | undefined, place: Place, profile: Profile = PROFILE): m is OdModule =>
  !!m && m.appliesTo.includes(place.type) && m.requires.every((s) => sourceShown(place.sources[s])) && inProfile(m, place, profile);

export function availableModules(all: Record<string, OdModule>, place: Place, profile: Profile = PROFILE, flagged: string[] = flaggedModuleIds()): OdModule[] {
  // Plus the modules a URL flag turns on (core/flagged-modules.ts), none by default
  return [...place.modules, ...flagged.filter((id) => !place.modules.includes(id))].map((id) => all[id]).filter((m): m is OdModule => usableModule(m, place, profile));
}

/** The modules that are ON, as objects: the place's offered ones, and the STORY-ONLY ones a step names: a module file
 *  the place can draw but does not offer in its layer panel (modules/README.md). The same rule for both: the place's
 *  kind, the sources shown, the profile. */
export function activeModules(ids: string[], all: Record<string, OdModule>, place: Place, profile: Profile = PROFILE): OdModule[] {
  return ids.map((id) => resolveModule(id, all, place, profile)).filter((m): m is OdModule => usableModule(m, place, profile));
}

/** One idea, two scales. A link names the idea (`?m=liniste-stele`); when the module of that id cannot be drawn on this
 *  kind of place, its twin for the place's kind (`liniste-stele-oras`) is, if any. */
export function resolveModule(id: string, all: Record<string, OdModule>, place: Place, profile: Profile = PROFILE): OdModule | undefined {
  const own = all[id];
  if (usableModule(own, place, profile)) return own;
  return all[`${id}-${place.type}`] ?? own;
}

/** The layer a place opens with when picked: the buildings in 3D when it has them (the city as itself), else the first
 *  one it offers; none when it offers nothing. The order in place.json stays free for the layer panel. */
export const OPENING_MODULE = 'cladiri-3d';
export function openingModule(offered: OdModule[]): string[] {
  const pick = offered.find((m) => m.id === OPENING_MODULE) ?? offered[0];
  return pick ? [pick.id] : [];
}

/** Turns one module on, switching off the others of its group. */
export function toggleModule(active: string[], mod: OdModule, all: Record<string, OdModule>, on: boolean): string[] {
  const rest = active.filter((id) => id !== mod.id && !(on && mod.group && all[id]?.group === mod.group));
  return on ? [...rest, mod.id] : rest;
}
