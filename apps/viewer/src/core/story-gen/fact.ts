// A fact of a place, read from the files the code already has (the manifest, sources.json, the modules, the approved
// stories). The story generator picks and orders these; its texts cite a fact only as `{layer.key}`, never as a
// number. 2.2.

export type FactKind = 'count' | 'share' | 'measure' | 'part-of' | 'series-peak' | 'series-trend' | 'series-top' | 'series-spread';
export type Tier = 'A' | 'B' | 'C' | 'D' | 'U';
export type Honesty = 'measured' | 'modelled' | 'mixed' | 'unknown';
/** A map camera: [lng, lat, zoom, bearing, pitch], as stories/*.json write it. */
export type Cam = [number, number, number, number, number];

export interface Fact {
  /** "manhattan:trees.species_count" or "manhattan:noise-reports.reports_by_hour#peak". */
  id: string;
  /** cluj-napoca | manhattan */
  place: string;
  /** The manifest's layer and key; a text writes it as {layer.key}, NEVER as a number. */
  layer: string;
  key: string;
  kind: FactKind;
  /** Only for the score and the thresholds; it never reaches a text. */
  value: number;
  /** From the key's suffix: _pct -> %, _km, _m, _ha, _km2, _min, _n / count -> pcs. */
  unit: string | null;
  /** part-of: loud_km of total_km (the same layer). */
  whole?: { layer: string; key: string };
  /** "layer.seriesId" for a chart (map-chart-card / clock-run). */
  series?: string;
  /** The module that draws the layer (its `requires`); null = a fact with no map, only for context / the final step. */
  module: string | null;
  /** The suggested camera (from the approved stories that cite the key or the layer). */
  cam: Cam | null;
  /** The step's time (from the source story; an 'hours' series: the peak hour). */
  t: string | null;
  source: string;
  license: string;
  extracted: string | null;
  /** U = the layer is not in sources.json. */
  tier: Tier;
  honesty: Honesty;
  /** A data completeness key (with_*_pct, *_src_pct): the "how we know" fact. */
  quality: boolean;
}
