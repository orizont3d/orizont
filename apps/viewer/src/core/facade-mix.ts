// A facade by the building's recorded use, not all
// tall ones in glass. Pure: tags -> a material index (building-look.ts FACADE_MATERIALS, 1-based) and a plaster colour,
// a deterministic share per building from its seed. OSM's own building:material always wins. Illustrative.
import { materialIndex } from './building-look';
import { familyOfUse } from './building-use';

/** Discreet plasters: white, beige, warm greys, a few pastels. */
export const PLASTERS = ['#ece8df', '#e4dccb', '#d9cdb6', '#cfc8bd', '#c8c0b2', '#e8dcc4', '#e6d3c0', '#d6dccb', '#dcd3dc', '#ebe0b8'] as const;
export interface FacadeMixLook { glassFromH: number; glassShare: number; panelShare: number }
export interface FacadeMix { kind: number; color: string | null }
const PLASTER = 7, CONCRETE = 2, GLASS = 3;
const frac = (x: number) => x - Math.floor(x);

export function facadeMix(p: Record<string, unknown>, height: number, seed: number, look: FacadeMixLook): FacadeMix {
  const own = materialIndex(p.material);
  if (own > 0) return { kind: own, color: null };
  const fam = familyOfUse(typeof p.kind === 'string' ? p.kind : null);
  const r = frac(seed * 7.31 + 0.17), rc = frac(seed * 13.7 + 0.53);
  const color = PLASTERS[Math.floor(rc * PLASTERS.length) % PLASTERS.length];
  const tall = height > 40, high = height >= look.glassFromH;
  // 18:42: glass only where the data says so (a glass material, above) or on a tall office or shop, a share of them;
  // no height alone makes glass.
  if ((fam === 'office' || fam === 'shop') && high) return r < look.glassShare ? { kind: GLASS, color: null } : { kind: CONCRETE, color };
  if (fam === 'home' || (height >= 15 && fam === null) || tall) return { kind: height >= 15 && r < look.panelShare ? CONCRETE : PLASTER, color };
  return { kind: 0, color: null };
}
