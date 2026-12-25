// The map's side of core/uat-focus.ts: the opacity of the two UATs' green polygons (and their outlines) as the focus gives it; the layers' own opacity back when there is none.
import type { Map as MLMap } from 'maplibre-gl';
import { DIM, onUatFocus, shareOf, type UatFocusNow } from '../core/uat-focus';

const SHARED = ['od:limite-uat-granita-halo', 'od:limite-uat-granita'];

// The neighbors' choropleth, its outlines and its circles follow the same focus (their `uat` property is the UAT's id).
const BASE: Record<string, { prop: string; base: number }> = { 'od:spatii-verzi-fill': { prop: 'fill-opacity', base: 0.8 }, 'od:spatii-verzi-contur': { prop: 'line-opacity', base: 1 }, 'od:spatii-verzi-limita': { prop: 'line-opacity', base: 1 }, 'od:spatii-verzi-limita-margine': { prop: 'line-opacity', base: 1 }, 'od:spatii-verzi-limita-floresti': { prop: 'line-opacity', base: 1 }, 'od:bani-vecini-fill': { prop: 'fill-opacity', base: 0.85 }, 'od:bani-vecini-contur': { prop: 'line-opacity', base: 1 }, 'od:bani-vecini-contur-gol': { prop: 'line-opacity', base: 1 }, 'od:bani-vecini-cerc': { prop: 'circle-opacity', base: 0.92 } };
/** The paint value of a layer for the shares: a `match` on the feature's UAT. */
export const opacityFor = (base: number, f: UatFocusNow) => ['match', ['get', 'uat'], ...Object.entries(f.share).flatMap(([id, k]) => [id, base * k]), base * f.rest];
export function wireUatFocus(m: MLMap) {
  onUatFocus((f) => {
    if (!m.getStyle()) return;
    for (const [id, { prop, base }] of Object.entries(BASE)) {
      if (!m.getLayer(id)) continue;
      m.setPaintProperty(id, prop as never, (f ? opacityFor(base, f) : base) as never);
    }
    // the border the two share is lit while the cue is on Florești (0 while Cluj-Napoca is full, 1 once it has dimmed)
    for (const id of SHARED) if (m.getLayer(id)) m.setPaintProperty(id, 'line-opacity', (f && f.focus === 'floresti' ? Math.min(1, Math.max(0, (1 - shareOf(f, 'cluj-napoca')) / (1 - DIM))) : 0) as never);
  });
}
