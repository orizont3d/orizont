// The registry holds nothing else: the Processing Toolbox tree, the dialog, the validation, "Show query / command" and
// the History all read these objects. Adding a tool = adding one ToolDef (see registry.ts).
import type { FeatureCollection } from 'geojson';
import type { AnalysisResult, AnalysisRun, ResultProvenance } from './types';

export interface L10n { en: string; ro: string }

/** Where the tool RUNS. browser: in this tab (the DuckDB-WASM catalog operations, and the in-app JS tools); server: a job of the
 *  operations service (ops/tools.py); interactive: a tool that already lives in the map app (it needs the app's map, so the toolbox
 *  lists it and says where its button is; it is not rewritten here). */
export type RunsOn = 'browser' | 'server' | 'interactive';

/** The categories of the study's table, in the order of the tree. */
export const CATEGORIES = [
  { id: 'vector', label: { en: 'Vector geoprocessing', ro: 'Geoprocesare vectorială' } },
  { id: 'topology', label: { en: 'Topology', ro: 'Topologie' } },
  { id: 'networks', label: { en: 'Networks', ro: 'Rețele' } },
  { id: 'terrain', label: { en: 'Terrain', ro: 'Teren' } },
  { id: 'raster', label: { en: 'Raster analysis', ro: 'Analiza de rastere' } },
  { id: 'hydrology', label: { en: 'Hydrology', ro: 'Hidrologie' } },
  { id: 'visibility', label: { en: 'Visibility', ro: 'Vizibilitate' } },
  { id: 'interpolation', label: { en: 'Interpolation', ro: 'Interpolare' } },
  { id: 'spatial-stats', label: { en: 'Spatial statistics', ro: 'Statistică spațială' } },
  { id: 'access', label: { en: 'Access and catchments', ro: 'Acces și bazine' } },
  { id: 'indicators', label: { en: 'Indicators and inequality', ro: 'Indicatori și inegalitate' } },
  { id: 'time', label: { en: 'Time', ro: 'Timp' } },
  { id: 'point-clouds', label: { en: 'Point clouds', ro: 'Nori de puncte' } },
  { id: 'cartography', label: { en: 'Cartography', ro: 'Cartografie' } },
  { id: 'editing', label: { en: 'Editing', ro: 'Editare' } },
  { id: 'data', label: { en: 'Data and conversions', ro: 'Date și conversii' } },
] as const satisfies readonly { id: string; label: L10n }[];
export type CategoryId = (typeof CATEGORIES)[number]['id'];

export type GeometryKind = 'any' | 'point' | 'line' | 'polygon';
export type ParamType = 'number' | 'integer' | 'enum' | 'boolean' | 'text' | 'datetime' | 'kinds' | 'layer' | 'column' | 'range' | 'raster';

export interface ParamDef {
  id: string;
  type: ParamType;
  label: L10n;
  help?: L10n;
  unit?: string;
  min?: number;
  max?: number;
  default?: unknown;
  values?: readonly string[];            // enum
  optional?: boolean;
  /** layer: the geometry accepted, and where the layer comes from. */
  geometry?: GeometryKind;
  from?: readonly ('studio' | 'place' | 'chain' | 'point')[];
  /** column: the layer parameter it reads its columns from, and whether it must be numeric. */
  of?: string;
  numeric?: boolean;
  /** Not usable yet: the reason shown next to the (disabled) field. */
  disabled?: string;
}

export interface Provenance { text: string; license?: string; level?: 'A' | 'B' | 'C' | 'D'; url?: string }

export interface InteractiveInfo {
  /** The map app's toolbar button (its accessible name in English), where the tool is used. */
  button: string;
  note?: L10n;
}

export interface ToolDef {
  id: string;
  category: CategoryId;
  label: L10n;
  description: L10n;
  params: ParamDef[];
  runsOn: RunsOn;
  /** browser tools: the engines that can run it, in order of preference ('duckdb-wasm' = in the tab, 'server' = the service's DuckDB). */
  engines?: readonly ('duckdb-wasm' | 'js' | 'server')[];
  /** A catalog operation (toolbox/ops/<id>): the template it runs; it can be a step of a chain. */
  catalogOp?: string;
  /** A server tool (ops/tools.py): the tool id and the manifest key its result is read from. */
  /** A tool the service answers in ONE request (POST /analysis/run/<id>: Hydrology, Interpolation; ops/analysis.py), not as a job. */
  analysis?: { input: 'dem' | 'points' | 'layers'; endpoint: string; engine?: 'gis' };
  serverTool?: { id: string; manifestKey: string; statsKeys: string[]; module: string | null; available: boolean; exposed: string[] };
  interactive?: InteractiveInfo;
  provenance: Provenance;
  /** The result is a model, not a measurement (the walking area, the shade): the layer and the History say "estimated". */
  estimated?: boolean;
  output: { geometry: GeometryKind | 'none' | 'same'; note: L10n };
  /** Shown next to the result when the method needs a caution (a statistic's interpretation). */
  interpretation?: L10n;
  /** The method's kind: a standard named in the literature (the same as QGIS / ArcGIS / PySAL) or a heuristic of ours;
   *  `note` says what is simplified. Absent = not classified yet. */
  method?: { kind: 'standard' | 'heuristic'; note: L10n };
  /** The QGIS and ArcGIS Pro algorithms this tool matches; searchable by those names. */
  parity?: { qgis: string; arcgis: string };
}

export type Values = Record<string, unknown>;

export interface StudioLayer {
  id: string;
  name: string;
  origin: 'upload' | 'result';
  geometry: 'point' | 'line' | 'polygon' | 'mixed' | 'none';
  fc: FeatureCollection;
  source: string;
  license?: string;
  level?: string;
  estimated?: boolean;
  /** A plain sentence about what the layer is not (rows left out by a limit, for example), shown in the inspector. */
  note?: string;
  /** The History entry that made it (a result), so a result can be traced back to its tool and parameters. */
  madeBy?: string;
  /** Raster results (Hydrology, Interpolation): pictures drawn under the vector features. */
  rasters?: RasterOverlay[];
  run?: AnalysisRun;
  resultProvenance?: ResultProvenance;
  /** The person's own raster (a GeoTIFF / COG kept by the operations service, batch 2a): what the tools send (`id`) and
   *  what the project keeps. */
  userRaster?: UserRasterRef;
}

/** A raster the person added: the service's id (the start of the file's SHA-256) and what it is. Null = not known, never guessed. */
export interface UserRasterRef {
  id: string; sha256: string; bytes: number; name: string; cog: boolean; width: number; height: number; bands: number; band: number;
  bandType: string; nodata: number | string | null; epsg: number; crsName: string | null; cellM: number; bbox: [number, number, number, number];
  kind: 'elevation' | 'continuous' | 'classes'; unit: string | null;
  source: string; license: string; level: 'A' | 'B' | 'C' | 'D' | null; year: number | null;
  stats: { min: number | null; max: number | null; mean: number | null; valid_share?: number | null; approximate?: boolean };
  /** The file as base64, kept only when it is small enough to travel inside the project (RASTER_INLINE_MAX). */
  inline?: string;
}

/** What a raster result's legend says: the numbers always, never only a colour. */
export type Legend =
  | { kind: 'continuous'; min: number; max: number; log?: boolean; stops: [number, string][]; title?: string; unit?: string | null }
  | { kind: 'classes'; items: { label: string; color: string }[]; title?: string; unit?: string | null };

/** A georeferenced picture on the map: a PNG (data URL), its four corners as [lon, lat] (top-left, top-right, bottom-right, bottom-left). */
export interface RasterOverlay {
  id: string; name: string; dataUrl: string; coordinates: [number, number][]; width: number; height: number;
  legend: Legend; unit?: string | null; stats: Record<string, number | null>; geotiff?: string | null;
}

/** The variogram: the empirical semivariogram points and the fitted curve, as numbers (the chart and its table both read these). */
export interface VariogramFigure {
  kind: 'variogram'; title: string; model: string; nugget: number; sill: number; range_m: number;
  empirical: { lag: number[]; gamma: number[]; pairs: number[] }; curve: { lag: number[]; gamma: number[] };
}

export interface TableData { columns: string[]; rows: (string | number | boolean | null)[][]; truncated?: boolean }

export interface RunOutcome {
  /** A new layer (a temporary result on the map), when the tool makes one. */
  layer?: Omit<StudioLayer, 'id' | 'madeBy'>;
  table: TableData;
  /** One sentence, as it is announced ("12 features, total area 31,214 m2"). */
  summary: string;
  /** The SQL, or the command, or the function that ran, with its parameters: "Show query / command". */
  query: string;
  notes: string[];
  sources: { layer: string; source?: string; license?: string; level?: string; url?: string }[];
  /** A server tool's result: the manifest entry key (read through the service), shown as a card with a link to the map. */
  manifest?: { place: string; key: string; module: string | null; statsKeys: string[] };
  estimated?: boolean;
  /** Figures that go with the table (the variogram of a kriging). */
  figures?: VariogramFigure[];
  /** The GeoTIFFs the service wrote (paths on the computer running it). */
  files?: string[];  /** The same answer as ONE AnalysisResult (set by the runner; core/analysis/from-toolbox.ts). */
  result?: AnalysisResult;
}

export const geometryOf = (types: Set<string>): StudioLayer['geometry'] => {
  const k = new Set<string>();
  for (const t of types) k.add(t.endsWith('Point') ? 'point' : t.endsWith('LineString') ? 'line' : t.endsWith('Polygon') ? 'polygon' : 'x');
  k.delete('x');
  return k.size === 0 ? 'none' : k.size === 1 ? ([...k][0] as 'point' | 'line' | 'polygon') : 'mixed';
};
