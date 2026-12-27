// SPDX-License-Identifier: Apache-2.0
// The page's place: per module of the story its layers (ids as "<module>::<layer>"), its legend items and its title,
// read from the same modules with the same theme as the examples' build (tools/build.mts: the story's theme,
// `legend(theme, undefined, place)`), and the page's own changes over them (page-overrides.json, moved here from the
// examples' tools: one file for both). The legend box reads it (legend.ts).
import type { OdModule } from '@orizont3d/viewer/core/module';
import type { Place, Theme } from '@orizont3d/viewer/core/types';
import type { PagePlace } from '@orizont3d/maplibre-story/layout/story-page.js';
import OVERRIDES from './page-overrides.json';

type Obj = Record<string, unknown>;
interface PlaceOverrides { legends?: Record<string, Record<string, Obj>>; steps?: Record<string, Record<string, Obj>>; paint?: Record<string, Obj> }

/** The page's own changes for a place: legends, steps (by story id, then step index), paint (by "<module>::<layer>"). */
export function pageOverrides(placeId: string): PlaceOverrides {
  const all = OVERRIDES as unknown as Record<string, PlaceOverrides | string>;
  const o = all[placeId];
  return o && typeof o === 'object' ? o : {};
}

/** The page's place for the story's modules (every module any step shows, else the story's). */
export function pagePlace(place: Place, ids: Iterable<string>, registry: Record<string, OdModule | undefined>, theme: Theme): PagePlace {
  const o = pageOverrides(place.id);
  const layers: Record<string, unknown[]> = {}, legends: Record<string, unknown[]> = {}, titles: PagePlace['titles'] = {};
  for (const id of ids) {
    const m = registry[id];
    if (!m || layers[id]) continue;
    try {
      const ls = (m.layers?.(theme) ?? []).map((l) => ({ ...l, id: `${id}::${l.id}`, layout: { ...((l as { layout?: Obj }).layout ?? {}), visibility: 'none' } })) as (Obj & { id: string; paint?: Obj })[];
      for (const l of ls) if (o.paint?.[l.id]) l.paint = { ...(l.paint ?? {}), ...o.paint[l.id] };
      layers[id] = ls;
    } catch { continue; }
    // the items are copied: the overrides change the page's copy, not the module's
    try { legends[id] = (m.legend?.(theme, undefined, place) ?? []).map((it) => ({ ...it })); } catch { legends[id] = []; }
    titles![id] = m.title;
  }
  for (const [id, items] of Object.entries(o.legends ?? {})) for (const [i, patch] of Object.entries(items)) { const it = legends[id]?.[+i] as Obj | undefined; if (it) Object.assign(it, patch); }
  return { place: { bbox: place.bbox as [number, number, number, number] | undefined }, layers, legends, titles };
}

/** Every module a story shows: the story's and each step's own. */
export function storyModules(story: { modules?: readonly string[]; steps: readonly { modules?: readonly string[] }[] }): string[] {
  const all = new Set<string>(story.modules ?? []);
  for (const st of story.steps) for (const m of st.modules ?? []) all.add(m);
  return [...all];
}
