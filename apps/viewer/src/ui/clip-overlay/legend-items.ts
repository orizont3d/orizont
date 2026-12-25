import { type Story } from '../../core/stories';
import { modules } from '../../core/modules';
import { places, resolveTheme } from '../../core/config';
import { swatchKind } from '../swatch-kind';
import { lightTints, sunAt } from '../../map/atmosphere';

const COLOUR_PROPS = ['fill-extrusion-color', 'fill-color', 'line-color', 'circle-color'] as const;

export function legendShowsMap(id: string, story: Story, paint?: (layerId: string, prop: string) => unknown): boolean {
  const mod = modules[id];
  if (!mod) return false;
  const defs = mod.layers(resolveTheme(story.theme));
  const own = defs.find((l) => l.id === id) as { type?: string; paint?: Record<string, unknown> } | undefined;
  // Only the colours the module's own layer paints are read back (MapLibre throws for a property of another layer
  // type: asking a circle layer its `fill-extrusion-color` ended the whole clip overlay on 01-copacii-cluj).
  for (const prop of COLOUR_PROPS) {
    if (!own?.paint || !(prop in own.paint)) continue;
    const live = paint?.(`od:${id}`, prop);
    if (live !== undefined && JSON.stringify(live) !== JSON.stringify(own.paint[prop])) return false;
  }
  if (!defs.some((l) => l.type === 'fill-extrusion')) return true;
  return !story.steps.some((st) => {
    if (st.clip === false || !(st.modules ?? story.modules).includes(id)) return false;
    const place = places[st.place ?? story.place], theme = resolveTheme(st.theme ?? story.theme);
    const times = [st.t ?? story.t, st.t2].filter((t): t is string => !!t);
    return !!place && times.some((t) => lightTints(sunAt(place, t), theme));
  });
}

/** A module's legend for the clip: each swatch's kind inferred from the layers as the app's legend does, and a swatch
 *  that stands for layers (`layers`) drawn from their live paint: each ring the layer's colour and opacity on the map
 *  now (the theme, its preset, the tune), else as the module paints it in the story's theme. */
export function legendItems(id: string, story: Story, paint?: (layerId: string, prop: string) => unknown) {
  const mod = modules[id];
  if (!mod) return undefined;
  const theme = resolveTheme(story.theme), defs = mod.layers(theme);
  return mod.legend(theme, undefined, places[story.place]).map((it) => {
    const rings = it.layers?.map((lid, k, all) => {
      const own = defs.find((l) => l.id === lid), p = (own && 'paint' in own ? own.paint : {}) as Record<string, unknown>;
      // the circle's paint not asked of a layer the module draws as another type
      const live = (prop: string) => (!own || own.type === 'circle' ? paint?.(`od:${lid}`, prop) : undefined);
      const color = [live('circle-color'), p['circle-color']].find((v): v is string => typeof v === 'string') ?? it.color;
      // An opacity written as an expression (by zoom, by source): the ring's usual share, the core whole.
      const opacity = [live('circle-opacity'), p['circle-opacity']].find((v): v is number => typeof v === 'number') ?? (k === all.length - 1 ? 1 : 0.3);
      return { color, opacity };
    });
    const live = rings?.length ? rings[Math.min(rings.length - 1, 1)].color : it.color;
    return { ...it, color: live, kind: swatchKind(it, defs), ...(rings?.length ? { rings } : {}) };
  });
}
