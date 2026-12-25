// The order of layers: the order in the list IS the drawing order, top of the list drawn on top (ArcGIS Map Viewer,
// Felt, QGIS, Maputnik). Every move has a keyboard path (buttons, Alt+Arrow) besides dragging (WCAG 2.5.7).
//
// Groups: a layer names its group (or none); the members of a group are kept next to each other. Moving a layer past the
// edge of its group first takes it OUT of the group (or into the neighbouring one), without changing its place; the next
// move then swaps it (the ArcGIS Map Viewer behaviour, which keeps the list readable with only up / down).

export interface Ordered { id: string; group?: string | null }

/** Moves the item `id` to `to` (clamped), the others keep their order. Returns the same array when nothing moves. */
export function moveTo<T extends { id: string }>(list: readonly T[], id: string, to: number): T[] {
  const from = list.findIndex((x) => x.id === id);
  if (from < 0) return list as T[];
  const at = Math.max(0, Math.min(list.length - 1, to));
  if (at === from) return list as T[];
  const out = list.slice();
  const [it] = out.splice(from, 1);
  out.splice(at, 0, it);
  return out;
}

/** One step up (-1, towards the top of the list = drawn above) or down (+1), group-aware. */
export function step<T extends Ordered>(list: readonly T[], id: string, dir: -1 | 1): T[] {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return list as T[];
  const j = i + dir;
  const me = list[i];
  const g = me.group ?? null;
  if (j < 0 || j >= list.length) {
    // at the very edge: a grouped layer leaves its group, in place
    return g ? list.map((x) => (x.id === id ? { ...x, group: null } : x)) : (list as T[]);
  }
  const other = list[j];
  const og = other.group ?? null;
  if (og === g) return moveTo(list, id, j);
  // crossing a group's edge: change group first, keep the place
  if (g) return list.map((x) => (x.id === id ? { ...x, group: null } : x));
  return list.map((x) => (x.id === id ? { ...x, group: og } : x));
}

/** Puts a layer into a group (or none): it joins the group's block, at its end (or stays in place when the group is empty). */
export function setGroup<T extends Ordered>(list: readonly T[], id: string, group: string | null): T[] {
  const me = list.find((x) => x.id === id);
  if (!me || (me.group ?? null) === group) return list as T[];
  const without = list.filter((x) => x.id !== id);
  const moved = { ...me, group };
  if (!group) {
    // out of a group: right after that group's block, so the layer stays where the eye left it
    const old = me.group ?? null;
    const last = without.map((x) => x.group ?? null).lastIndexOf(old);
    const at = last < 0 ? list.indexOf(me) : last + 1;
    const out = without.slice(); out.splice(Math.min(at, out.length), 0, moved); return out;
  }
  const last = without.map((x) => x.group ?? null).lastIndexOf(group);
  const out = without.slice();
  out.splice(last < 0 ? list.indexOf(me) : last + 1, 0, moved);
  return out;
}

/** The blocks of the list: consecutive members of a group, or a single ungrouped layer. */
export function blocks<T extends Ordered>(list: readonly T[]): { group: string | null; items: T[] }[] {
  const out: { group: string | null; items: T[] }[] = [];
  for (const x of list) {
    const g = x.group ?? null;
    const last = out[out.length - 1];
    if (g && last && last.group === g) last.items.push(x); else out.push({ group: g, items: [x] });
  }
  return out;
}

/** A whole group one block up or down (it jumps over the neighbouring block: a layer or another group). */
export function stepGroup<T extends Ordered>(list: readonly T[], group: string, dir: -1 | 1): T[] {
  const bs = blocks(list);
  const i = bs.findIndex((b) => b.group === group);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= bs.length) return list as T[];
  const out = bs.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out.flatMap((b) => b.items);
}

/** Makes every group's members consecutive (a file written by hand, an old project), the group placed at its first member. */
export function normalizeGroups<T extends Ordered>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of list) {
    const g = x.group ?? null;
    if (!g) { out.push(x); continue; }
    if (seen.has(g)) continue;
    seen.add(g);
    out.push(...list.filter((y) => (y.group ?? null) === g));
  }
  return out;
}

/** "Moved Parks up: 2 of 5" for the live region (the list is the alternative to the drag). */
export function positionText(list: readonly Ordered[], id: string, name: string, groupName?: string | null): string {
  const i = list.findIndex((x) => x.id === id);
  return `${name}: ${i + 1} of ${list.length}${groupName ? `, in group ${groupName}` : ''}`;
}

// ---- the viewer: the drawing order of the app's modules on the MapLibre map ----

export interface OrderMap {
  getStyle(): { layers?: { id: string; source?: unknown }[] } | undefined;
  moveLayer(id: string, beforeId?: string): void;
}

/** `lo=` in the link: the active modules, top first ("a,b,c"); unknown ids are dropped by the reader. */
export const encodeOrder = (ids: readonly string[]) => ids.join(',');
export const decodeOrder = (text: string | null, known: readonly string[]): string[] => {
  if (!text) return [];
  const k = new Set(known);
  return [...new Set(text.split(',').map((s) => s.trim()).filter((s) => k.has(s)))];
};

export function orderedIds(active: readonly string[], order: readonly string[]): string[] {
  const on = new Set(active);
  const head = order.filter((id) => on.has(id));
  return [...head, ...active.filter((id) => !head.includes(id))];
}

/** Moves the style layers of each module (the `od:` layers on the module's source `<place>/<key>`) so the modules are
 *  drawn in `topFirst` order. Everything else (the basemap, its labels above the data, the 3D layers) keeps its place:
 *  the modules are re-stacked under whatever sat right above the highest of them. Returns the ids moved, bottom first. */
export function applyModuleOrder(map: OrderMap, sources: Record<string, string>, topFirst: readonly string[]): string[] {
  const layers = map.getStyle()?.layers ?? [];
  const ofModule = (mod: string) => layers.filter((l) => l.id.startsWith('od:') && l.source === sources[mod]).map((l) => l.id);
  const all = topFirst.flatMap(ofModule);
  if (!all.length) return [];
  // already in order (bottom first, consecutive): nothing to move, so a 'styledata' listener does not loop
  const pos = [...topFirst].reverse().flatMap(ofModule).map((id) => layers.findIndex((l) => l.id === id));
  if (pos.every((p, i) => i === 0 || p === pos[i - 1] + 1)) return [];
  const top = Math.max(...all.map((id) => layers.findIndex((l) => l.id === id)));
  const anchor = layers[top + 1]?.id;
  const moved: string[] = [];
  for (const mod of [...topFirst].reverse()) for (const id of ofModule(mod)) { map.moveLayer(id, anchor); moved.push(id); }
  return moved;
}
