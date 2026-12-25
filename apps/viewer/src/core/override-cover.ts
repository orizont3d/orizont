// A theme that keeps the
// basemap style of the one before it is repainted in place, no style reload (which stalled the step): the paints the
// old theme's overrides touched go back to the style's own values (kept when first overridden), then the new theme's
// overrides are applied. Pure here: which (layer, property) pairs a theme's overrides touch on the given layer ids.
import type { Theme } from './types';

type Rule = { match: string; paint: Record<string, unknown> };

/** Every `layer|property` a theme's overrides paint, on the given layer ids. */
export function touchedPaints(theme: Pick<Theme, 'basemap'>, layerIds: string[]): Set<string> {
  const out = new Set<string>();
  for (const r of (theme.basemap.overrides ?? []) as Rule[]) { const re = new RegExp(r.match); for (const id of layerIds) if (re.test(id)) for (const k of Object.keys(r.paint)) out.add(`${id}|${k}`); }
  return out;
}

/** Whether every pair `prev` paints is also painted by `next` (the dusk sister over the day theme: yes; back: no). */
export function overridesCover(next: Pick<Theme, 'basemap'>, prev: Pick<Theme, 'basemap'>, layerIds: string[]): boolean {
  const after = touchedPaints(next, layerIds);
  for (const key of touchedPaints(prev, layerIds)) if (!after.has(key)) return false;
  return true;
}
