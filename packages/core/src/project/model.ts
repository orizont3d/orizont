// The project file `.od.json` is the ONE source of truth for a map: the place, the camera, the theme and its style
// overrides, the layers with their data, the groups, the drawings, the story steps, the print page and the publish
// settings. `schemas/project.schema.json` says the same for other tools (project.test.ts checks the two agree). Pure.
import type { Annotation } from '../annotations/model';
import type { LayerGroup, LayerRecord } from '../layers/types';
import type { PropertyValue } from '../layers/property';
import type { WidgetCard } from './widgets';
import type { SectionCut } from './sections';
import type { RasterOverlay } from '../analysis/types';
import type { UserRasterRef } from '../analysis/toolbox-types';

export const PROJECT_FORMAT = 'od-project';
export const PROJECT_VERSION = 1;
export const PROJECT_EXT = '.od.json';

export const LIMITS = {
  bytes: 50_000_000, layers: 100, groups: 30, featuresPerLayer: 200_000, title: 120, name: 120, text: 500,
  popupFields: 20, filterDepth: 4, annotations: 500, steps: 50, overrides: 500, views: 4,
  charts: 50, chartRows: 2000, chartColumns: 30, chartCell: 200,
} as const;

export interface GeoFeature { type: 'Feature'; id?: string | number; geometry: { type: string; coordinates?: unknown; geometries?: unknown[] } | null; properties: Record<string, unknown> | null }
export interface GeoCollection { type: 'FeatureCollection'; features: GeoFeature[] }

export type DataFormat = 'geojson' | 'csv' | 'gpx' | 'kml' | 'shapefile' | 'result';
export const DATA_FORMATS: DataFormat[] = ['geojson', 'csv', 'gpx', 'kml', 'shapefile', 'result'];

/** Where a layer's features are. `inline`: in the file. `omitted`: left out on purpose (saved without data; the person adds
 *  the file again). `place`: a layer of a place the operations service serves again. `module`: drawn by the app's module
 *  (its tiles), nothing to store. `none`: nothing to store (the drawings are in `annotations`). */
/** `rasters`: the pictures of a raster result (a PNG data URL, its four corners, the legend with its numbers), kept with
 *  the features so a saved analysis opens as it was. */
/** `raster`: the person's own GeoTIFF / COG (batch 2a): the reference the operations service keeps it under (id = the start of
 *  the SHA-256) and its metadata, the preview picture, and the file itself as base64 only up to RASTER_INLINE_BYTES. */
export type RasterRefData = Omit<UserRasterRef, 'inline'>;
export const RASTER_INLINE_BYTES = 2 * 1024 * 1024;
export type LayerData =
  | { kind: 'inline'; format: DataFormat; fileName?: string; features: GeoCollection; rasters?: RasterOverlay[] }
  | { kind: 'raster'; format: 'geotiff'; fileName: string; raster: RasterRefData; inline?: string; preview?: RasterOverlay }
  | { kind: 'omitted'; format: DataFormat; fileName?: string; count: number }
  | { kind: 'place'; place: string; layer: string }
  | { kind: 'module' }
  | { kind: 'none' };
export const DATA_KINDS = ['inline', 'omitted', 'place', 'module', 'none', 'raster'] as const;

export interface ProjectLayer extends LayerRecord { data: LayerData }

export interface ProjectView { center: [number, number]; zoom: number; bearing: number; pitch: number }
export type PaperSize = 'A4' | 'A3';
/** The print page's items and formats (apps/viewer/src/core/page/types.ts has the same shape: PageLayout, PageItem). */
export const PAGE_ITEM_KINDS = ['map', 'title', 'subtitle', 'legend', 'scale', 'north', 'sources', 'logo'] as const;
export const PAGE_LAYOUT_FORMATS = ['A4', 'A3', '16:9', '4:5'] as const;
export interface ProjectPageItem { kind: (typeof PAGE_ITEM_KINDS)[number]; x: number; y: number; w: number; h: number; visible: boolean; north?: 'auto' | 'always' }
/** The arrangement of the page: one box per item as shares of the sheet (0..1). */
export interface ProjectPageLayout { format: (typeof PAGE_LAYOUT_FORMATS)[number]; orientation: 'landscape' | 'portrait'; items: ProjectPageItem[]; mapAlt?: string }
export interface ProjectPage {
  title: string; subtitle: string; size: PaperSize; orientation: 'landscape' | 'portrait'; legend: boolean; scale: boolean; north: boolean; sources: true;
  layout?: ProjectPageLayout;
  /** The legend's unit per layer id, written after every class range ("persons / km2"). */
  units?: Record<string, string>;
}
export type PublishTemplate = 'map-panel-fullbleed' | 'embed-card' | 'data-page';
export const PUBLISH_TEMPLATES: PublishTemplate[] = ['map-panel-fullbleed', 'embed-card', 'data-page'];
export interface ProjectPublish { id: string; template: PublishTemplate; languages: ('ro' | 'en')[]; use: 'noncommercial' | 'commercial'; description: string }

export interface ProjectTheme { id: string | null; overrides: Record<string, PropertyValue> }

/** A story step (the explorer's steps, a scrolly page): a view and the layers shown. */
export interface ProjectStep { title: string; text: string; view: ProjectView | null; layers: string[];
  time?: string; chart?: string; seconds?: number }

/** COADA #18 (adopt/vederi-multiple): 2 to 4 maps side by side. View A is the main map; the others each show their
 *  own year, theme and layer set. `linked` views follow one camera; an unlinked view keeps the camera it had when it
 *  was unlinked (`camera`). `layers` null = the same layers as view A. */
export type ViewsLayout = '1x2' | '2x1' | '2x2';
export const VIEWS_LAYOUTS: ViewsLayout[] = ['1x2', '2x1', '2x2'];
export interface ProjectViewSpec { label: string; theme: string | null; year: number | null; layers: string[] | null; linked: boolean; camera: ProjectView | null }
export interface ProjectViews { layout: ViewsLayout; views: ProjectViewSpec[] }
/** COADA #15 (`?f=grafice-csv`): a chart made from a pasted table, kept with its own table so it is drawn again the same
 *  way. The cells stay text as pasted; `decimal` is how the numbers are written (null = no separator needed). */
export const CHART_TYPES = ['bar', 'grouped-bar', 'stacked-bar', 'line', 'dot', 'scatter', 'small-multiples', 'slope', 'dumbbell', 'pie'] as const;
export type ChartType = (typeof CHART_TYPES)[number];
export interface ProjectChart {
  id: string;
  title: string;
  note: string;
  type: ChartType;
  /** The column on the category / time axis (or x of a scatter). */
  x: string;
  /** The value columns drawn, in order. */
  y: string[];
  decimal: 'dot' | 'comma' | null;
  /** The person's choice of how a column is read, where it differs from the detection. */
  kinds?: Record<string, 'number' | 'date' | 'category'>;
  theme: 'light' | 'dark';
  table: { header: string[]; rows: string[][] };
  /** Required before export: printed on the chart. */
  source: string;
  license: string;
}

export interface OdProject {
  format: typeof PROJECT_FORMAT;
  version: typeof PROJECT_VERSION;
  title: string;
  place: string;
  savedAt: string | null;
  view: ProjectView | null;
  theme: ProjectTheme;
  layers: ProjectLayer[];
  groups: LayerGroup[];
  annotations: Annotation[];
  steps: ProjectStep[];
  page: ProjectPage;
  publish: ProjectPublish;
  /** Several synchronized views (optional: absent = one map). */
  views?: ProjectViews;
  /** The charts made from tables (absent = none; older files have none). */
  charts?: ProjectChart[];
  /** The indicator cards (COADA #14): what each card asks, never its value. Absent in older files = none. */
  widgets?: WidgetCard[];
  /** COADA #35: the sections and cut-away boxes drawn on the map (absent: none). */
  sections?: SectionCut[];
}

export const defaultPage = (title = ''): ProjectPage => ({ title, subtitle: '', size: 'A4', orientation: 'landscape', legend: true, scale: true, north: true, sources: true });
export const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'map';
/** A page folder name: the one given when it is one, else made from it, else from the title (never empty). */
export const publishId = (id: unknown, title = ''): string => (typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : typeof id === 'string' && /[a-z0-9]/i.test(id) ? slug(id) : slug(title));
export const defaultPublish = (title = ''): ProjectPublish => ({ id: slug(title), template: 'map-panel-fullbleed', languages: ['en'], use: 'noncommercial', description: '' });

export function emptyProject(place = 'cluj-napoca', title = 'Untitled map'): OdProject {
  return { format: PROJECT_FORMAT, version: PROJECT_VERSION, title, place, savedAt: null, view: null, theme: { id: null, overrides: {} }, layers: [], groups: [], annotations: [], steps: [], page: defaultPage(title), publish: defaultPublish(title), widgets: [] };
}
