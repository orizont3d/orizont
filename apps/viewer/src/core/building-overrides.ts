// Applied to the buildings read from the tiles (core/tiles.ts finestFeatures) and to the drawn volumes' base
// (three/volumes-layer.ts). Nothing invented beyond what the place's file states.

export interface BuildingOverride { h?: number; base?: number; roof?: string; note?: string }

let byId = new Map<string, BuildingOverride>();
let version = 0;

export function setBuildingOverrides(rec: Record<string, BuildingOverride> | undefined): boolean {
  const next = new Map(Object.entries(rec ?? {}));
  if (JSON.stringify([...next]) === JSON.stringify([...byId])) return false;
  byId = next; version++;
  return true;
}
export const overrideOf = (id: unknown): BuildingOverride | undefined => (byId.size ? byId.get(String(id)) : undefined);
export const overridesVersion = () => version;

/** The feature's properties with its override's height and roof (a new object; the tile's own is left alone). */
export function patchedProperties<P extends Record<string, unknown> | null | undefined>(p: P): P {
  const o = p ? overrideOf(p.id) : undefined;
  if (!o) return p;
  const out: Record<string, unknown> = { ...p };
  if (o.h !== undefined) { out.h = o.h; out.h_src = 'checked'; }
  if (o.roof !== undefined) { out.roof = o.roof; out.roof_src = 'checked'; delete out.roof_h; }
  return out as P;
}
