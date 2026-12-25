import type { PropertyValue } from './property';
import type { AnalysisRun } from '../analysis/types';
import type { Group as FilterGroup } from '../attribute-filter';

export type { FilterGroup };

export type LayerKind = 'base' | 'module' | 'userdata' | 'annotation' | 'analysis';
export const LAYER_KINDS: LayerKind[] = ['base', 'module', 'userdata', 'annotation', 'analysis'];

export type Tier = 'A' | 'B' | 'C' | 'D';
export const TIERS: Tier[] = ['A', 'B', 'C', 'D'];
/** How sure the numbers are (the data registry's words): a measurement, a model, an estimate, or not known. */
export type Certainty = 'measured' | 'modeled' | 'estimated' | 'unknown';
export const CERTAINTIES: Certainty[] = ['measured', 'modeled', 'estimated', 'unknown'];

/** Who made the data, under which license, how good. Null = not known (null over wrong: never a guessed source). */
export interface Provenance {
  /** The source, named ("OpenStreetMap contributors", "INS, 2021 census"). */
  text: string | null;
  /** SPDX id when there is one (ODbL-1.0, CC-BY-4.0), else the license as written. */
  licence: string | null;
  tier: Tier | null;
  year: number | null;
  certainty: Certainty | null;
  url?: string;
}
export const unknownProvenance = (): Provenance => ({ text: null, licence: null, tier: null, year: null, certainty: null });

export interface LayerStyle {
  color: PropertyValue<string>;
  opacity: PropertyValue<number>;
  /** Line width, and the outline width of areas (px). */
  width: PropertyValue<number>;
  /** Point radius (px). */
  radius: PropertyValue<number>;
  /** The outline of points and areas: a fixed color (the halo that keeps a mark readable on any basemap). */
  outline: string;
}

export interface LayerLabels { field: string | null; size: number }
export interface LayerPopup { title: string | null; fields: string[] }

export interface LayerRecord {
  id: string;
  name: string;
  kind: LayerKind;
  /** Where the features come from: a module id (`servicii`), a file (`file:parks.geojson`), a place layer of the
   *  service (`place:cluj-napoca/green`), `annotations`, or a tool run (`run:<history id>`). The registry of sources
   *  will give these ids their own entries; until then the prefix says the kind. */
  source: string;
  visible: boolean;
  group: string | null;
  style: LayerStyle;
  filter: FilterGroup | null;
  labels: LayerLabels;
  popup: LayerPopup;
  provenance: Provenance;
  /** A plain sentence about what the layer is not (rows left out by a limit...). */
  note?: string;
  /** Made-up or test data: every page made from the project marks it SAMPLE (next to the layer and every feature). */
  sample?: boolean;
  /** The run that made an analysis layer (tool, parameters, inputs, where and when), so it can be traced and redone. */
  analysis?: AnalysisRun;
}

export interface LayerGroup { id: string; name: string; collapsed: boolean }

/** Okabe-Ito order: distinguishable with the common color-vision deficiencies; a new layer takes the next one. */
export const LAYER_COLORS = ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00', '#f0e442'];

export const defaultStyle = (color = LAYER_COLORS[0]): LayerStyle => ({
  color: { mode: 'fixed', value: color }, opacity: { mode: 'fixed', value: 0.6 }, width: { mode: 'fixed', value: 2 }, radius: { mode: 'fixed', value: 5 }, outline: '#ffffff',
});

export function newRecord(id: string, name: string, kind: LayerKind, source: string, over: Partial<Omit<LayerRecord, 'id' | 'name' | 'kind' | 'source'>> = {}): LayerRecord {
  return { id, name, kind, source, visible: true, group: null, style: defaultStyle(), filter: null, labels: { field: null, size: 12 }, popup: { title: null, fields: [] }, provenance: unknownProvenance(), ...over };
}
