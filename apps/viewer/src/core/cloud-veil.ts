// Through the clouds (#248): when the camera itself is inside the cloud deck (the landing from the globe, a step that
// drops from the city's height to the street), the view whitens with the deck, as much as the deck is dense, and
// clears as the camera leaves it. Pure; the cloud layer draws it as a veil over its frame. Loaded with the clouds.

/** How much the veil covers (0..1): the camera `camZ` metres above the sea against a deck centred at `altitude`,
 *  `thickness` thick, of `coverage` 0..1. Soft at the deck's two faces (a fifth of the thickness, at least 80 m),
 *  never fully opaque, so the map is always seen through it. */
export function deckVeil(camZ: number, altitude: number, thickness: number, coverage: number): number {
  if (coverage <= 0 || thickness <= 0) return 0;
  const half = thickness / 2, soft = Math.max(80, thickness * 0.2);
  const dist = Math.abs(camZ - altitude);
  // 1 well inside, 0 beyond the face plus the soft margin.
  const inside = Math.min(1, Math.max(0, (half + soft - dist) / soft));
  const t = inside * inside * (3 - 2 * inside);
  return Math.min(0.9, t * (0.25 + 0.65 * Math.min(1, coverage)));
}
