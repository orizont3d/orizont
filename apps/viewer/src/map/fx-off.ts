// `&fxoff=roofs,facades,trees,terrain,fog,reveal,water` turns those off from the link, to compare. Read once, before
// the app rewrites the link.
export const fxOffOf = (search: string) => new Set((new URLSearchParams(search).get('fxoff') ?? '').split(',').map((x) => x.trim()).filter(Boolean));
const first = typeof location !== 'undefined' ? fxOffOf(location.search) : new Set<string>();
export const fxOff = (what: string) => first.has(what);
/** `&terrainz=<zoom>`: the relief from a coarser DEM, to compare (scripts/check-perf.mjs); 0 without it. */
const firstZ = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('terrainz')) || 0 : 0;
export const terrainZOverride = () => firstZ;
/** `&terrainflat=1`: on steps without the relief the terrain stays loaded and drawn, flat
 *  (exaggeration 0), instead of switched off; to measure whether a single switch is cheaper than drawing it flat. */
const firstFlat = typeof location !== 'undefined' && new URLSearchParams(location.search).get('terrainflat') === '1';
export const terrainFlatProbe = () => firstFlat;

/** `?hide=<regex>` hides every style layer whose id matches, after each
 *  style load and whenever layers come back (captures only: the day's images, the storyboard). */
export const hideOf = (search: string): RegExp | null => { const v = new URLSearchParams(search).get('hide'); if (!v) return null; try { return new RegExp(v); } catch { return null; } };
export function applyHide(m: { getStyle(): { layers: { id: string }[] } | undefined; setLayoutProperty(id: string, k: string, v: unknown): unknown }, re: RegExp | null) {
  if (!re || !m.getStyle()) return;
  for (const l of m.getStyle()!.layers) if (re.test(l.id)) { try { m.setLayoutProperty(l.id, 'visibility', 'none'); } catch { /* not a layer with layout */ } }
}
