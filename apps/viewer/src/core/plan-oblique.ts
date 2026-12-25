// Plan oblique relief (after Imhof's and Patterson's "plan oblique" and Jenny's work): a 2D map in which every
// point is moved straight up the screen in proportion to its height, a style between 2D and 3D that fits a steady
// tilt. Pure maths on lng/lat: the shift is northwards, in metres, for a north-up map. Lines are drawn back to front
// (the southernmost last) so a nearer ridge covers a farther one.
export interface ObliqueLook { /** Metres of shift per metre of height (tan of the tilt away from vertical view). */ lift: number; exaggeration: number }
export const PLAN_OBLIQUE: ObliqueLook = { lift: 0.7, exaggeration: 1 };

const M_PER_DEG_LAT = 110574;

/** The point moved north by height * lift * exaggeration metres. A missing (NaN) height leaves it where it is (no data
 *  is never faked into a shift). */
export function obliquePoint(p: [number, number], height: number, look: ObliqueLook = PLAN_OBLIQUE): [number, number] {
  if (!Number.isFinite(height)) return p;
  return [p[0], p[1] + (height * look.lift * look.exaggeration) / M_PER_DEG_LAT];
}

/** A line with each vertex lifted by `heightAt(lng, lat)`. */
export function obliqueLine(line: [number, number][], heightAt: (lng: number, lat: number) => number, look: ObliqueLook = PLAN_OBLIQUE): [number, number][] {
  return line.map((p) => obliquePoint(p, heightAt(p[0], p[1]), look));
}

/** Lines in drawing order for the painter's algorithm: northernmost (farthest) first, by each line's mean latitude
 *  before the lift. Returns indices into `lines`. */
export function obliqueDrawOrder(lines: [number, number][][]): number[] {
  const mean = lines.map((l) => l.reduce((s, p) => s + p[1], 0) / Math.max(1, l.length));
  return lines.map((_, i) => i).sort((a, b) => mean[b] - mean[a]);
}

export interface ObliqueProfilesLook extends ObliqueLook { /** Number of profile lines across the view. */ lines: number; /** Samples along each line. */ samples: number }
export const PLAN_OBLIQUE_PROFILES: ObliqueProfilesLook = { ...PLAN_OBLIQUE, lines: 70, samples: 140 };

/** The look from a theme's fx block (`fx.planOblique`, own defaults, off), kept in range. */
export function planObliqueOf(fx: unknown): ObliqueProfilesLook & { enabled: boolean; fill: string; line: string } {
  const raw = ((fx as { planOblique?: Record<string, unknown> } | undefined)?.planOblique) ?? {};
  const o = { enabled: false, fill: '#f3f6f7', line: '#06141b', ...PLAN_OBLIQUE_PROFILES, ...raw } as ObliqueProfilesLook & { enabled: boolean; fill: string; line: string };
  o.lines = Math.min(200, Math.max(5, Math.round(Number(o.lines) || PLAN_OBLIQUE_PROFILES.lines)));
  o.samples = Math.min(400, Math.max(10, Math.round(Number(o.samples) || PLAN_OBLIQUE_PROFILES.samples)));
  return o;
}

/** Profile polygons for the box (west, south, east, north), in drawing order (northernmost first, so a nearer ridge
 *  covers a farther one). Each polygon runs along the profile line with every vertex lifted by its height, and closes
 *  along the same line unlifted, so it fills the band between the ground line and the ridge. A missing height (NaN)
 *  leaves that vertex on the ground line. */
export function obliqueProfiles(box: [number, number, number, number], heightAt: (lng: number, lat: number) => number, look: ObliqueProfilesLook = PLAN_OBLIQUE_PROFILES): [number, number][][] {
  const [w, s, e, n] = box, out: [number, number][][] = [];
  for (let i = look.lines - 1; i >= 0; i--) {
    const lat = s + ((n - s) * i) / Math.max(1, look.lines - 1), base: [number, number][] = [], top: [number, number][] = [];
    for (let j = 0; j < look.samples; j++) {
      const lng = w + ((e - w) * j) / (look.samples - 1);
      base.push([lng, lat]);
      top.push(obliquePoint([lng, lat], heightAt(lng, lat), look));
    }
    out.push([...top, ...base.slice().reverse(), top[0]]);
  }
  return out;
}
