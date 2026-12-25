// The 3D terrain the modules ask for, kept per map, so an effect can scale it and the style's own setTerrain reads the
// same factor (map/style-layers.ts).
type Terrain = { source: string; exaggeration: number };
const full = new WeakMap<object, Terrain | null>();
export function setFullTerrain(m: object, t: Terrain | null) { full.set(m, t); }
export const fullTerrain = (m: object) => full.get(m) ?? null;
