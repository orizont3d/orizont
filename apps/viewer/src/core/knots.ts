export interface Knot {
  id: number; name: string; n: number; kinds: number; dominant: string; /** The kind most over-represented against the city, and by how much. */ lead?: string; lead_lq?: number; area_ha: number; per_ha: number | null;
  stable: boolean; centre: [number, number]; groups: Record<string, number>;
}
export interface KnotSummary {
  params: { min_cluster_size: number; min_samples: number; epsilon_m: number; hull_ratio: number; margin_m: number; stability_sizes: number[] };
  places: number; knots: Knot[];
}

/** A knot's bar: its kinds in a fixed order, as shares of the knot (they add up to 1). */
export function knotParts(k: Knot, order: string[]): { group: string; share: number }[] {
  const total = order.reduce((a, g) => a + (k.groups[g] ?? 0), 0) || 1;
  return order.map((g) => ({ group: g, share: (k.groups[g] ?? 0) / total })).filter((p) => p.share > 0);
}

/** The file next to the knots GeoJSON (data/<place>/knots.geojson -> knots.json). */
export const summaryUrl = (geojsonUrl: string) => geojsonUrl.replace(/\.geojson$/, '.json');

let hovered: number | null = null;
// No hover on the map by default. The knots' outlines answer the pointer only while their panel
// (ui/KnotPanel.tsx, the bars and the table they light) is open.
let panels = 0;
/** The knots' panel is open; call the returned function when it closes. */
export function knotPanelShown(): () => void { panels++; let done = false; return () => { if (!done) { done = true; panels--; } }; }
export const knotPanelOpen = () => panels > 0;
const listeners = new Set<(id: number | null) => void>();
/** The knot hovered or focused anywhere (bar, row, outline), or none. */
export function hoverKnot(id: number | null): void {
  if (id === hovered) return;
  hovered = id;
  for (const fn of listeners) fn(id);
}
export function onKnotHover(fn: (id: number | null) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const hoveredKnot = () => hovered;
