// Plain GeoJSON-like shapes the parsers hand over, and the issue a person reads. No library types, so the worker stays small.
export type Position = number[];
export type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'MultiPoint'; coordinates: Position[] }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'MultiLineString'; coordinates: Position[][] }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };
export type Prop = string | number | boolean | null;
export type Props = Record<string, Prop>;
export interface Feature { type: 'Feature'; geometry: Geometry; properties: Props }
export interface FeatureCollection { type: 'FeatureCollection'; features: Feature[] }

/** A raw feature before validation: geometry in the source's own CRS and any property value. */
export interface RawFeature { geometry: unknown; properties: Record<string, unknown> }

export type Format = 'geojson' | 'csv' | 'gpx' | 'kml' | 'shapefile';
export type GeometryKind = 'point' | 'line' | 'polygon' | 'mixed';

export type IssueCode =
  | 'EMPTY' | 'TOO_BIG' | 'EXTENSION' | 'TYPE_MISMATCH' | 'UNSUPPORTED_FORMAT' | 'NOT_DATA'
  | 'JSON_INVALID' | 'JSON_DEPTH' | 'XML_INVALID' | 'XML_DOCTYPE'
  | 'ZIP_INVALID' | 'ZIP_TOO_MANY' | 'ZIP_BOMB' | 'ZIP_PATH' | 'ZIP_NO_DATA' | 'ZIP_ENCRYPTED'
  | 'SHP_INVALID' | 'SHP_NO_PRJ' | 'DBF_INVALID' | 'DBF_ENCODING'
  | 'CRS_UNKNOWN' | 'CRS_UNSUPPORTED' | 'CRS_NEEDED' | 'CRS_SUGGEST' | 'CRS_OUT_OF_RANGE' | 'CRS_AXES'
  | 'CRS_NOT_HERE' | 'FORMAT_NOT_HERE'
  | 'CSV_NO_COORDS' | 'CSV_BAD_ROWS' | 'CSV_EMPTY'
  | 'GEOM_INVALID' | 'GEOM_REPAIRED' | 'GEOM_NULL' | 'TOO_MANY' | 'COLUMNS_CUT' | 'TEXT_CUT'
  | 'URL_INVALID' | 'URL_SCHEME' | 'URL_PRIVATE' | 'URL_HOST' | 'CONSENT_REQUIRED' | 'FETCH_FAILED' | 'FETCH_CORS' | 'FETCH_STATUS' | 'FETCH_TIMEOUT' | 'FETCH_ABORTED' | 'URL_TYPE' | 'URL_REDIRECT'
  | 'INTERNAL';

export interface Issue { code: IssueCode; level: 'error' | 'warning' | 'info'; n?: number; detail?: string }

export class UserDataError extends Error {
  code: IssueCode;
  detail?: string;
  n?: number;
  constructor(code: IssueCode, detail?: string, n?: number) {
    super(`${code}${detail ? `: ${detail}` : ''}`);
    this.code = code; this.detail = detail; this.n = n;
  }
}

export interface Field { name: string; type: 'number' | 'string' | 'boolean'; distinct: number; min?: number; max?: number; values?: string[]; missing: number }

export type Bbox = [number, number, number, number];

export interface CrsInfo { epsg: number; how: 'declared' | 'prj' | 'chosen' | 'wgs84-by-range' | 'format' }

export interface ParsedLayer {
  name: string;
  format: Format;
  crs: CrsInfo;
  features: Feature[];
  geometry: GeometryKind;
  fields: Field[];
  bbox: Bbox | null;
  /** Counts for the aria-live line: read, kept, dropped. */
  stats: { read: number; kept: number; dropped: number; repaired: number };
  issues: Issue[];
}

export type IngestResult = { ok: true; layer: ParsedLayer } | { ok: false; issues: Issue[] };

export interface IngestOptions {
  /** The CRS the person chose (EPSG code) when the file does not say. */
  crs?: number;
  /** A CRS the caller imposes (EPSG code); it wins over the one the file names. */
  forceCrs?: number;
  /** A caller's own CRS list; without it, crs.ts's short list. A null answer refuses the code. */
  resolveCrs?: (epsg: number) => ((x: number, y: number) => Position) | null;
  /** 'yx' = the first number is the northing (the Romanian x / y habit). */
  axisOrder?: 'xy' | 'yx';
  /** CSV: columns the person picked when the names are not obvious. */
  xField?: string;
  yField?: string;
  wktField?: string;
  limits?: Partial<import('./limits').Limits>;
}
