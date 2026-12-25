// The automatic style: a neutral colour by geometry; on request, a column drives the colour as categories (up to 7 and
// "other", colour-blind safe) or five quantile classes. A feature with no value gets the grey "no data" look, never a
// neighbour's colour. The MapLibre expression comes from core/attribute-style (names go through ['get', key], never concatenated).
import { attributeExpression, attributeValue, type AttributeRule } from '../core/attribute-style';
import { config } from './config';
import type { Field, Feature } from '@orizont3d/core/userdata/types';

// Okabe-Ito without black: distinguishable under the common colour-vision deficiencies.
export const CATEGORY_COLORS = ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00', '#f0e442'];
export const SEQUENTIAL = ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'];

export interface LegendRow { label: string; color: string; count: number }
export interface AutoStyle { field: string | null; rule: AttributeRule | null; legend: LegendRow[] }

export const styleable = (fields: Field[]): Field[] => fields.filter((f) => (f.type === 'string' && f.distinct >= 1 && f.distinct <= 50) || (f.type === 'number' && f.max !== undefined && f.min !== undefined && f.max > f.min));

function quantileStops(values: number[], k: number): number[] {
  const v = [...values].sort((a, b) => a - b); const out: number[] = [];
  for (let i = 0; i < k; i++) { const q = v[Math.min(v.length - 1, Math.floor((i * v.length) / k))]; if (!out.length || q > out[out.length - 1]) out.push(q); }
  return out;
}

export function autoStyle(features: Feature[], fields: Field[], field: string | null): AutoStyle {
  const f = field ? fields.find((x) => x.name === field) : undefined;
  if (!f) return { field: null, rule: null, legend: [{ label: 'Features', color: config.defaultColor, count: features.length }] };
  const noData = config.noDataColor;
  if (f.type === 'number') {
    const vals = features.map((x) => x.properties[f.name]).filter((v): v is number => typeof v === 'number');
    const bounds = quantileStops(vals, 5);
    const stops: [number, string][] = bounds.map((b, i) => [b, SEQUENTIAL[Math.round((i * 4) / Math.max(1, bounds.length - 1))]]);
    const rule: AttributeRule = { attr: f.name, kind: 'steps', stops, noData };
    const counts = stops.map(() => 0); let missing = 0;
    for (const x of features) { const v = x.properties[f.name]; if (typeof v !== 'number') { missing++; continue; } let k = 0; stops.forEach(([b], i) => { if (v >= b) k = i; }); counts[k]++; }
    const legend = stops.map(([b, color], i) => ({ label: i + 1 < stops.length ? `${b} to under ${stops[i + 1][0]}` : `${b} and over`, color, count: counts[i] }));
    if (missing) legend.push({ label: 'No data', color: noData, count: missing });
    return { field: f.name, rule, legend };
  }
  const counts = new Map<string, number>(); let missing = 0;
  for (const x of features) { const v = x.properties[f.name]; if (v === null || v === undefined) missing++; else counts.set(String(v), (counts.get(String(v)) ?? 0) + 1); }
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, CATEGORY_COLORS.length);
  const values: Record<string, string> = {}; top.forEach(([k], i) => { values[k] = CATEGORY_COLORS[i]; });
  const rule: AttributeRule = { attr: f.name, kind: 'categories', values, noData, other: noData };
  const legend: LegendRow[] = top.map(([k, c], i) => ({ label: k, color: CATEGORY_COLORS[i], count: c }));
  const other = sorted.slice(CATEGORY_COLORS.length).reduce((s, [, c]) => s + c, 0);
  if (other) legend.push({ label: 'Other', color: noData, count: other });
  if (missing) legend.push({ label: 'No data', color: noData, count: missing });
  return { field: f.name, rule, legend };
}

export const colorExpression = (s: AutoStyle) => (s.rule ? attributeExpression(s.rule) : config.defaultColor);
export const colorOf = (s: AutoStyle, v: unknown) => (s.rule ? String(attributeValue(s.rule, v)) : config.defaultColor);
