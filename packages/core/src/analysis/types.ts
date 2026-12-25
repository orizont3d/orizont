import type { FeatureCollection, Geometry } from 'geojson';
import type { Certainty, LayerStyle, Tier } from '../layers/types';
import type { Legend, ParamDef, RasterOverlay, TableData, VariogramFigure } from './toolbox-types';

export type Lang = 'en' | 'ro';
/** English always; Romanian when it was written (never machine-filled: null over wrong). */
export interface Text { en: string; ro?: string }

/** Which family of analyses: the toolbox's tools, G2 analysis, P3 scenario. */
export type EngineId = 'toolbox' | 'g2-analysis' | 'p3-scenario';
export type RanOn = 'browser' | 'server';
export type OutputKind = 'layer' | 'table' | 'stats' | 'figure' | 'text';
/** The method: a standard (named in the literature, same as QGIS / ArcGIS) or a heuristic; null = not classified yet. */
export type MethodKind = 'standard' | 'heuristic';

export interface AnalysisInput {
  geometry: 'any' | 'point' | 'line' | 'polygon';
  from: 'layer' | 'draw' | 'place' | 'file';
  label: Text;
}

export interface AnalysisDef {
  id: string;
  version: number;
  engine: EngineId;
  label: Text;
  question: Text;
  method: { text: Text; kind: MethodKind | null; reference?: string };
  inputs: Record<string, AnalysisInput>;
  params: ParamDef[];
  /** In order of preference; AD15 (browser = a question, server = processing) decides at run time. */
  runsOn: RanOn[];
  limits?: { browserMaxAreaKm2?: number; browserMaxFeatures?: number; serverMaxFeatures?: number };
  outputs: OutputKind[];
  /** The result is a model, not a measurement. */
  estimated?: boolean;
}

/** One input as it was at the run: the layer (its id, name and tier), a point typed in, or a layer of the place's data. */
export interface RunInput {
  layerId?: string;
  name?: string;
  /** "point:lon,lat" typed in, or a place layer name; kept as written. */
  ref?: string;
  geometry?: Geometry;
  tier?: Tier | null;
  source?: string | null;
  dataVersion?: string;
}

/** What makes a result traceable: saved with the layer in the project and shown in the inspector. */
export interface AnalysisRun {
  def: string;
  defVersion: number;
  /** The tool's name as the History shows it. */
  label: string;
  params: Record<string, unknown>;
  inputs: Record<string, RunInput>;
  ranOn: RanOn;
  /** The engine that answered, when it is known (`duckdb-wasm`, `server DuckDB`, `js`, `ops /analysis/run`). */
  engine?: string;
  at: string;
  place?: string;
  /** "from the map, at street level"; null when the tool does not say (never guessed). */
  precision: Text | null;
}

/** A number of the result: null with the reason, never a 0 that was not computed. */
export interface Stat {
  key: string;
  label: string;
  value: number | string | null;
  unit?: string | null;
  nullReason?: 'not_computed' | 'no_data' | 'not_published' | 'not_applicable';
}

export interface AnalysisLayer {
  geometry: 'point' | 'line' | 'polygon' | 'mixed' | 'none';
  fc: FeatureCollection;
  style?: LayerStyle;
  rasters?: RasterOverlay[];
}

export interface ResultProvenance {
  /** The ids / names of the input sources, then the method's own source. */
  sources: string[];
  /** The weakest (most restricted) tier of the inputs: A, C, B, D; null when an input's tier is not known. */
  tier: Tier | null;
  /** At least one input is non-commercial (tier B or a non-commercial license): the result is too, whatever its tier.
   *  The license gate (core/profile.ts licenseGate) reads it. */
  nonCommercial: boolean;
  certainty: Certainty | null;
  estimated: boolean;
  notes: string[];
  /** The licenses of the inputs as written (the result inherits them: an ODbL input makes an ODbL result). */
  licenses: string[];
}

export interface AnalysisResult {
  run: AnalysisRun;
  layer?: AnalysisLayer & { name: string };
  table?: TableData;
  stats: Stat[];
  figures?: VariogramFigure[];
  text: Text;
  query?: string;
  provenance: ResultProvenance;
  /** Files the service wrote (GeoTIFFs), paths on the computer running it. */
  files?: string[];
  /** A server tool whose result stays in the place's data (its manifest key). */
  manifest?: { place: string; key: string; module: string | null; statsKeys: string[] };
}

export type { Legend, RasterOverlay, TableData };
