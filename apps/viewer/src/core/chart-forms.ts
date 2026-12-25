// The new chart forms of the study, as series the Chart draws: every neighbourhood sorted by its value (form 1),
// or from zero both ways when the value is a change (form 2); two moments per unit joined by a line (form 3). Pure.
import type { Series } from '@orizont3d/data/manifest';
import type { SubunitValue } from './subunits';
import type { Lang } from './types';

/** Every unit with a value, largest first: diverging when any value is negative or the metric is a change. */
export function rankSeries(id: string, ranking: SubunitValue[], label: Record<Lang, string>, unit?: string, signed = false, current?: string): Series | null {
  const rows = ranking.filter((r): r is SubunitValue & { value: number } => typeof r.value === 'number' && Number.isFinite(r.value)).sort((a, b) => b.value - a.value);
  if (rows.length < 3) return null;
  const diverging = signed || rows.some((r) => r.value < 0);
  const at = current ? rows.findIndex((r) => r.id === current) : -1;
  return { id, kind: diverging ? 'diverging' : 'ordered', label, unit: unit ?? null, x: rows.map((r) => r.name), values: rows.map((r) => r.value), ...(at >= 0 ? { current: at } : {}) };
}

/** Two moments per unit (form 3): the units with both values, in the order of the second. */
export function slopeSeries(id: string, label: Record<Lang, string>, moments: [string, string], units: { name: string; from: number | null; to: number | null }[], unit?: string): Series | null {
  const rows = units.filter((u): u is { name: string; from: number; to: number } => typeof u.from === 'number' && typeof u.to === 'number').sort((a, b) => b.to - a.to);
  if (rows.length < 2) return null;
  return { id, kind: 'slope', label, unit: unit ?? null, moments, x: rows.map((r) => r.name), from: rows.map((r) => r.from), values: rows.map((r) => r.to) };
}
