// A roof garden
// is drawn ONLY on a roof counted in the manifest's buildings.stats.green_roof_ha (705 ha for Cluj-Napoca), so what the
// frame shows is that figure: the same rule as pipeline/sources/buildings_common.py write_features, a flat roof
// (OSM roof:shape) or any footprint of 0.05 ha (500 m2) or more. The figure is a potential, not added to the 86 ha nor
// to anyone's park access (roofs are private); the roof shape is known for under 1 % of the buildings, so the text
// says "potential" and "roof shape inferred for most buildings". The hook of the facade shader (W1) reads this.
export const GREEN_ROOF_MIN_HA = 0.05;

/** True when the building's roof is counted in green_roof_ha. `fpHa` from the tile, else from the ring's area (m2). Pure. */
export function greenRoof(p: { roof?: unknown; fp_ha?: unknown }, areaM2?: number): boolean {
  if (p.roof === 'flat') return true;
  const ha = typeof p.fp_ha === 'number' ? p.fp_ha : areaM2 !== undefined ? areaM2 / 10_000 : 0;
  return ha >= GREEN_ROOF_MIN_HA;
}

/** The same rule as a MapLibre filter expression (for a layer drawing the gardens on the module's tiles). */
export const GREEN_ROOF_FILTER = ['any', ['==', ['get', 'roof'], 'flat'], ['>=', ['coalesce', ['get', 'fp_ha'], 0], GREEN_ROOF_MIN_HA]] as const;
