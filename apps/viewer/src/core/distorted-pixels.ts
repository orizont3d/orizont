// The idea, kept here: a small grid of offsets (34 x 34, read NEAREST so each cell moves as one block), pushed by a
// moving cause and relaxed toward 0 by `*= 0.9` each frame, the image sampled at `uv - 0.02 * offset`. What changes
// here: the cause is not the mouse but the horizon line sweeping down the frame as the camera looks down (the passage
// of the story's beat 1 to 2), and the relaxation is written as a function of the clip's second instead of a per-frame
// loop: 0.9 per frame at 30 frames a second is exp(-3.16 t), so Play and the export draw the same offsets at the same
// second. Every cell's push comes from a fixed seed. Pure.
// Third-party code: see THIRD_PARTY.md.

export const DP_GRID = 34;
/** The relaxation of his loop, 0.9 a frame at 30 fps, as a rate per second. */
export const DP_DECAY = -Math.log(0.9) * 30;
/** His sampling strength (uv - 0.02 * offset). */
export const DP_STRENGTH = 0.02;

export interface DistortedLook {
  from: number; to: number;
  /** How hard a cell is pushed (offset units, before the 0.02 of the shader); 0 = off. */
  push?: number;
  seed?: number;
  /** The festival names: a small patch of the grid where each name is written, pushed at its second (`on`, the
   *  step's own) and relaxed over `spotSeconds`, so the name settles out of blocks with its star. */
  spots?: { at: [number, number]; on: number }[];
  spotSeconds?: number;
  /** more than one passage in the same step, each its own window */
  windows?: { from: number; to: number }[];
  image?: { file: string; aspect: number; in: [number, number]; out: [number, number]; /** A plain cross-fade, the whole frame at once, no blocks */ fade?: boolean };
  capture?: number;
}

/** The `image.file` that names the frame kept by the step before (`capture`), not a file: never fetched. */
export const PREV_FRAME = '@prev';
export const passageImageFile = (file: string | undefined | null): string | null => (file && file !== PREV_FRAME ? file : null);

/** Per cell (row 0 at the top): x, y offsets and the image's share (0 the map, 1 the image), `u` seconds into the step,
 *  or null outside the image's span. Each block switches at its own second inside the window (a fixed random), with a
 *  short push around it (his blocks, settling). Pure. */
export function imageMixAt(look: DistortedLook, u: number | null, out = new Float32Array(DP_GRID * DP_GRID * 4)): Float32Array | null {
  const im = look.image;
  if (!im || u === null || u < im.in[0] || u > im.out[1]) return null;
  if (im.fade) {
    const k = (x: number) => x * x * (3 - 2 * x);
    const m = u < im.out[0] ? (u >= im.in[1] ? 1 : k(Math.min(1, Math.max(0, (u - im.in[0]) / Math.max(1e-3, im.in[1] - im.in[0]))))) : 1 - k(Math.min(1, Math.max(0, (u - im.out[0]) / Math.max(1e-3, im.out[1] - im.out[0]))));
    for (let i = 0; i < DP_GRID * DP_GRID; i++) { out[4 * i] = 0; out[4 * i + 1] = 0; out[4 * i + 2] = m; out[4 * i + 3] = 0; }
    return out;
  }
  const seed = look.seed ?? 25;
  for (let i = 0; i < DP_GRID * DP_GRID; i++) {
    const r = cellRandom(3 * i + 7, seed), r1 = cellRandom(2 * i, seed), r2 = cellRandom(2 * i + 1, seed);
    const tin = im.in[0] + r * 0.85 * (im.in[1] - im.in[0]), tout = im.out[0] + r * 0.85 * (im.out[1] - im.out[0]);
    const m = u < im.out[0] ? (u >= tin ? 1 : 0) : (u >= tout ? 0 : 1);
    const near = u < (im.in[1] + im.out[0]) / 2 ? tin : tout, k = Math.exp(-(((u - near) / 0.07) ** 2));
    out[4 * i] = k * (r1 - 0.5) * 6; out[4 * i + 1] = k * (0.4 + r2) * 6; out[4 * i + 2] = m; out[4 * i + 3] = 0;
  }
  return out;
}

/** A cell's fixed random number in [0, 1) (a hash of its index and the seed). */
export function cellRandom(i: number, seed: number): number {
  let h = (i * 374761393 + seed * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The offsets (x, y per cell, row 0 at the top) `u` seconds into the step, or null outside the window (and under
 *  reduced motion, u = null): nothing is drawn then. The horizon line crosses the frame from the top (at `from`) to the
 *  bottom (at the window's middle); each row is pushed as the line passes it, then relaxes. */
export function offsetsAt(look: DistortedLook, u: number | null, out = new Float32Array(DP_GRID * DP_GRID * 2)): Float32Array | null {
  if (look.windows?.length && u !== null) { const w = look.windows.find((x) => u >= x.from && u <= x.to); if (!w) return null; look = { ...look, from: w.from, to: w.to, windows: undefined }; }
  if (u === null || u < look.from || u > look.to || !(look.push ?? 1) || !(look.to > look.from)) return null;
  const push = look.push ?? 1, seed = look.seed ?? 25, span = Math.max(0.05, (look.to - look.from) / 2);
  // the window's last tenth fades every offset to 0, so the frame lands exactly on the city's at `to`
  const land = Math.min(1, Math.max(0, (look.to - u) / (0.1 * (look.to - look.from))));
  for (let row = 0; row < DP_GRID; row++) {
    const hit = look.from + (row / (DP_GRID - 1)) * span, dt = u - hit;
    const k = dt < 0 ? 0 : Math.exp(-DP_DECAY * dt) * land;
    for (let col = 0; col < DP_GRID; col++) {
      const i = row * DP_GRID + col, r1 = cellRandom(2 * i, seed), r2 = cellRandom(2 * i + 1, seed);
      // pushed mostly down (the sky falls into place), a little sideways; some cells hardly move
      out[2 * i] = k * push * (r1 - 0.5) * 6;
      out[2 * i + 1] = k * push * (0.4 + r2) * 8 * (r1 > 0.25 ? 1 : 0.2);
    }
  }
  return out;
}

let active: DistortedLook | null = null;
/** The current step's passage. */
export const setDistortedLook = (look: DistortedLook | null) => { active = look; };
export const distortedLookNow = () => active;

/** The names' patches (`look.spots`), given where each spot is on the frame (x, y in 0..1 from the top left, or null when
 *  off screen): the cells of a box to the right of the star (where the name is written: 8 cells wide, 2 tall) pushed
 *  at the spot's second and relaxed over `spotSeconds` (0.5 s), landing at 0. Null when no patch is moving. Pure. */
export function spotOffsetsAt(look: DistortedLook, u: number | null, where: ((at: [number, number]) => [number, number] | null), out = new Float32Array(DP_GRID * DP_GRID * 2)): Float32Array | null {
  if (u === null || !look.spots?.length) return null;
  const dur = look.spotSeconds ?? 0.5, seed = look.seed ?? 25;
  let any = false;
  out.fill(0);
  for (const sp of look.spots) {
    const dt = u - sp.on;
    if (dt < 0 || dt > dur) continue;
    const p = where(sp.at);
    if (!p) continue;
    const land = Math.min(1, Math.max(0, (dur - dt) / (0.2 * dur)));
    const k = Math.exp(-DP_DECAY * dt) * land, c0 = Math.floor(p[0] * DP_GRID), r0 = Math.floor(p[1] * DP_GRID);
    for (let row = r0 - 1; row <= r0 + 1; row++) for (let col = c0; col <= c0 + 8; col++) {
      if (row < 0 || col < 0 || row >= DP_GRID || col >= DP_GRID) continue;
      const i = row * DP_GRID + col;
      out[2 * i] += k * (cellRandom(2 * i, seed) - 0.5) * 8;
      out[2 * i + 1] += k * (cellRandom(2 * i + 1, seed) - 0.5) * 8;
      any = true;
    }
  }
  return any ? out : null;
}
