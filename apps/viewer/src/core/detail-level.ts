// One switch for how detailed a map is: fx.detail 'schematic' (the default: nothing added), 'city' (bridges with
// volume, helipads) or 'street' (also the mapped street lamps, furniture, zebra crossings and lit shop fronts); from
// 'city' up, the facades by type (F20). A story step sets it for its frame ("fx": { "detail": "street" }); each detail
// still draws only above its own zoom. An explicit fx.<detail> setting of the look keeps priority when the switch is
// 'schematic'. 'max' is 'street' plus the closest level of detail (fx.realismMax, core/realism-max.ts: the walls'
// relief, the plaster's grain, the weathering, the street's wear, the wet ground at the look's own wetness), for the
// last close-up of a descent; the strengths stay the look's (fx.realismMax.*), the level only turns them on.
export type Detail = 'schematic' | 'city' | 'street' | 'max';

/** No single object (a tree, a piece
 *  of street furniture, a car) is drawn under this zoom (~1:7,000); a wood is its area until then. Each object layer
 *  starts at it or later (the cars at 16). */
export const OBJECT_MIN_ZOOM = 15;

interface Switchable { shopSigns?: { enabled: boolean }; facades?: { enabled: boolean; types: boolean }; bridges: { enabled: boolean; never?: boolean }; helipads: { enabled: boolean }; streetLamps: { enabled: boolean }; furniture: boolean; crossings: boolean; shopFronts: { enabled: boolean }; realismMax?: { enabled: boolean } }

/** The fx values with the details the level asks for turned on (never off: a look may have turned one on itself). */
export function withDetail<T extends Switchable & { detail?: Detail }>(fx: T): T {
  const level = fx.detail ?? 'schematic';
  if (level === 'schematic') return fx;
  // Fx.bridges.never keeps them off at every level
  const out = { ...fx, bridges: { ...fx.bridges, enabled: !fx.bridges.never }, helipads: { ...fx.helipads, enabled: true } };
  // F20: the close frames' facades, by the building's type where OSM gives no material.
  if (fx.facades) out.facades = { ...fx.facades, enabled: true, types: true };
  if (level === 'street' || level === 'max') Object.assign(out, { streetLamps: { ...fx.streetLamps, enabled: true }, furniture: true, crossings: true, shopFronts: { ...fx.shopFronts, enabled: true }, ...(fx.shopSigns ? { shopSigns: { ...fx.shopSigns, enabled: true } } : {}) });
  if (level === 'max' && fx.realismMax) out.realismMax = { ...fx.realismMax, enabled: true };
  return out;
}
