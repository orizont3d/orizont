// The neighbourhoods of a place (subunits.geojson, from the pipeline) and the exact per-neighbourhood statistics of
// every layer (subunits-stats.json): the values in the neighbourhood labels and the rankings in the inspector.
import type { FeatureCollection } from 'geojson';
import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { getData } from '@orizont3d/data/get-data';
import type { ListViewSpec, OdModule, Row } from './module';
import type { Lang, Place } from './types';

export interface Subunit { id: string; name: string; type: string; approx: boolean; area_km2: number | null; label: [number, number] }
export interface SubunitStats { layers: string[]; subunits: Record<string, { name: string; area_km2: number | null; metrics: Record<string, number | null> }> }
export interface Subunits { units: Subunit[]; stats: SubunitStats | null }

export function useSubunits(place: Place): Subunits | null {
  const [data, setData] = useState<{ id: string; data: Subunits } | null>(null);
  useEffect(() => {
    const src = place.sources.subunits;
    if (!src) return; // a place without neighbourhoods: the stale data of another place is filtered by id below
    let alive = true;
    // Time limit + status checked; the stats are a file not every place has (said in the console only).
    const units = getData<{ features: { properties: Subunit }[] }>(dataUrl(src.url));
    const stats = getData<SubunitStats>(dataUrl(src.url.replace(/subunits\.geojson$/, 'subunits-stats.json')), { optional: true });
    Promise.all([units, stats]).then(([fc, st]) => {
      if (!alive || !fc) return;
      const list: Subunit[] = (fc.features as { properties: Subunit }[]).map((f) => f.properties).filter((p) => p.label);
      setData({ id: place.id, data: { units: list, stats: st } });
    }).catch(() => alive && setData(null));
    return () => { alive = false; };
  }, [place.id, place.sources.subunits]);
  return data?.id === place.id ? data.data : null;
}

export interface SubunitValue { id: string; name: string; value: number | null; text: string; label: [number, number]; /** The raw count behind a density. */ count?: number | null }

/** "12,8 m", "1.285", "60 dB": a metric formatted for a label. */
export function metricText(value: number | null, unit: string | undefined, lang: Lang, signed = false): string {
  if (value === null || value === undefined) return '-';
  const n = value.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 });
  const sign = signed && value > 0 ? '+' : '';
  return unit ? (unit === '%' ? `${sign}${n}%` : `${sign}${n} ${unit}`) : `${sign}${n}`;
}

/** A count with its noun: "6,657 trees"; in Romanian "de" before the noun from 20 on, unless the number ends in 01-19
 *  ("6.657 de copaci", "12 copaci", "101 copaci"). */
export function countText(n: number | null, noun: string | undefined, lang: Lang): string {
  const t = metricText(n, undefined, lang);
  if (!noun || n === null) return t;
  const r = Math.abs(Math.round(n)) % 100;
  return `${t} ${lang === 'ro' && Math.abs(n) >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}${noun}`;
}

/** The module's neighbourhood metric for every neighbourhood, best first. */
export function subunitValues(mod: OdModule, data: Subunits | null, lang: Lang): SubunitValue[] {
  const spec = mod.subunit;
  if (!spec || !data?.stats) return [];
  return data.units
    .map((u) => {
      const raw = data.stats?.subunits[u.id]?.metrics[spec.metric] ?? null;
      if (spec.perKm2) {
        // A count: its density over the neighbourhood's area; no area, no density (null, not a guess).
        const area = data.stats?.subunits[u.id]?.area_km2 ?? u.area_km2;
        const value = raw !== null && area ? raw / area : null;
        // The unit named ("2,819.6 trees / km² (6,657 trees)"; RO "2.819,6 copaci / km² (6.657 de copaci)").
        const noun = spec.noun?.[lang];
        const text = value === null ? '-' : `${metricText(Math.round(value * 10) / 10, noun ? `${noun} / km²` : '/ km²', lang)} (${countText(raw, noun, lang)})`;
        return { id: u.id, name: u.name, value, text, label: u.label, count: raw };
      }
      return { id: u.id, name: u.name, value: raw, text: metricText(raw, spec.unit, lang, spec.signed), label: u.label };
    })
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
}

/** The neighbourhood labels for the map: the name, the inspected layer's value under it and its rank (99 = none). */
export function subunitLabels(units: Subunit[], ranking: SubunitValue[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: units.map((u) => {
      const v = ranking.find((r) => r.id === u.id);
      return { type: 'Feature', geometry: { type: 'Point', coordinates: u.label }, properties: { name: u.name, value: v && v.value !== null ? v.text : '', rank: v ? ranking.indexOf(v) : 99 } };
    }),
  };
}

/** The labels a clip shows: the names alone unless the story asks for the metric
 *  (`clip.labelMetric`), so no unexplained number rides under a neighbourhood in the export. */
export function clipLabels(units: Subunit[], ranking: SubunitValue[], story: { clip?: { labelMetric?: boolean } } | null | undefined): FeatureCollection {
  return subunitLabels(units, story?.clip?.labelMetric ? ranking : []);
}

/** The module's per-neighbourhood table: one row per neighbourhood, the module's columns read from subunits-stats.json;
 *  null where a value is missing (null over wrong), no table without stats. Most residents first. */
export function unitTableSpec(mod: OdModule, data: Subunits | null): ListViewSpec | null {
  const spec = mod.unitTable;
  if (!spec || !data?.stats) return null;
  const first = spec.columns[0]?.metric;
  if (!first || !data.units.some((u) => data.stats?.subunits[u.id]?.metrics[first] !== undefined)) return null;
  const rows = data.units.map<Row>((u) => {
    const m = data.stats?.subunits[u.id]?.metrics ?? {};
    return { id: u.id, name: u.name, ...Object.fromEntries(spec.columns.map((c) => [c.metric, m[c.metric] ?? null])) };
  }).sort((a, b) => Number(b.residents_est ?? -1) - Number(a.residents_est ?? -1) || String(a.name).localeCompare(String(b.name)));
  return {
    caption: spec.caption,
    columns: [{ key: 'name', label: { ro: 'Cartier', en: 'Neighborhood' } }, ...spec.columns.map((c) => ({ key: c.metric, label: c.label, format: 'number' as const }))],
    rows,
  };
}
