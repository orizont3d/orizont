// #179: interior mapping on the lit windows: a room behind each one, its back wall, sides, floor and a brighter
// ceiling seen through the glass with the right parallax as the camera moves (the ride passes close to the facades).
// The windows' wall shader does it (three/city-shaders.ts WINDOW_FRAG, uRoom); a drawing ('illustrative'): no floor
// plan is known. Up close only (the far facades keep their average). Pure: the shade the ray meets.
export interface RoomsLook { enabled: boolean; /** Room depth behind the window (m). */ depth: number; /** How much of the room's shading shows, 0..1. */ mix: number }
export const ROOMS: RoomsLook = { enabled: false, depth: 5, mix: 0.85 };

/** The surface a view ray (in the room's frame: x along the wall, y up, z into the room, z > 0) from the point (px, py)
 *  of a bay `w` wide and `h` high meets first, and its shade (the shader's rule). */
export function roomHit(px: number, py: number, w: number, h: number, depth: number, r: [number, number, number]): { surface: 'back' | 'side' | 'floor' | 'ceiling'; shade: number } {
  const tx = Math.abs(r[0]) < 1e-4 ? 1e9 : (Math.sign(r[0]) * w / 2 - px) / r[0];
  const ty = Math.abs(r[1]) < 1e-4 ? 1e9 : (Math.sign(r[1]) * h / 2 - py) / r[1];
  const tz = depth / Math.max(r[2], 1e-3);
  const t = Math.min(tx, ty, tz);
  const surface = t === tz ? 'back' : t === tx ? 'side' : r[1] > 0 ? 'ceiling' : 'floor';
  const base = { back: 1, side: 0.72, ceiling: 1.18, floor: 0.55 }[surface];
  return { surface, shade: base * (1 + (0.62 - 1) * Math.min(1, Math.max(0, (t * r[2]) / depth))) };
}

let current = { depth: 0, mix: 0.85 };
export const roomsNow = () => current;
export function setRooms(look: RoomsLook) { current = { depth: look.enabled ? look.depth : 0, mix: look.mix }; }
