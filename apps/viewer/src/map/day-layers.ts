// The day's own layers and the step's projection are put back whenever the map loses them. A style reload (a theme
// re-applied) drops custom layers and the projection; Play's ending and opening set the globe on the map itself, so
// the app's state can say "mercator" while the map stays curved. Called on every step change and on every
// 'style.load'; idempotent.
export interface DayMap {
  getLayer(id: string): unknown; getProjection(): { type?: unknown } | undefined; setProjection(p: { type: 'globe' | 'mercator' }): unknown;
}
export interface DayLayer { id: string; wanted: boolean; add: () => void }

/** Adds, in the given order, every wanted layer that is not on the map (each once); sets the step's projection when the
 *  map has another. Returns what it did (for the test and the debug HUD). */
export function ensureDayLayers(m: DayMap, layers: DayLayer[], projection?: 'globe' | 'mercator'): string[] {
  const did: string[] = [];
  const z = (m as { getZoom?: () => number }).getZoom?.() ?? 99;
  if (projection && m.getProjection()?.type !== projection && (projection === 'globe' || z >= 3.3)) { m.setProjection({ type: projection }); did.push(`projection ${projection}`); }
  for (const l of layers) if (l.wanted && !m.getLayer(l.id)) { l.add(); did.push(`add ${l.id}`); }
  return did;
}

// MapLibre 6.13 (app/package.json): `style._loaded` is set once the style's JSON and layers are in; a private field,
// checked against each upgrade
export const styleUsable = (m: unknown) => (m as { style?: { _loaded?: boolean } }).style?._loaded === true;
