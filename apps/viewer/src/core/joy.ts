// The joy plot poster: the relief of the view as rows of elevation profiles stacked from the back (north, top) to the
// front (south), each one filled with the paper so it hides the rows behind it (Unknown Pleasures, the ridgeline
// maps). Pure sampling and geometry here; ui/JoyPlotDialog.tsx draws the poster.

export const JOY = {
  rows: 60,
  /** Peak height of a row's profile, in row spacings, for the view's whole range of heights. */
  scale: 4,
  /** Comma colours from the back row to the front one; empty = the theme's ink. */
  ramp: '',
  /** Seconds between rows as the poster draws itself in; 0 = all at once. */
  stagger: 0.03,
  /** Samples along a row. */
  cols: 220,
  lineWidth: 1.6,
  /** The ramp follows the rows (back to front) or the height of each stretch of line. */
  colorBy: 'row' as 'row' | 'height',
  /** The poster on a dark ground (the ink lightened), whatever the theme. */
  dark: false,
  /** The place's name and coordinates in the image; off = no text at all (the title goes in the post). */
  text: true,
};
export type JoyLook = typeof JOY;

/** Elevations of the box [w, s, e, n] on rows x cols (row 0 = north); null where the terrain gives none. */
export function sampleGrid(sample: (lng: number, lat: number) => number | null, box: [number, number, number, number], rows: number, cols: number): (number | null)[][] {
  const [w, s, e, n] = box;
  const out: (number | null)[][] = [];
  for (let r = 0; r < rows; r++) {
    const lat = n - ((n - s) * r) / Math.max(1, rows - 1);
    const row: (number | null)[] = [];
    for (let c = 0; c < cols; c++) row.push(sample(w + ((e - w) * c) / Math.max(1, cols - 1), lat));
    out.push(row);
  }
  return out;
}

/** The rows as polylines in a w x h frame (px, y down): row r's baseline at the top margin plus r spacings, each
 *  point raised by its height over the view's lowest, so the whole range lifts `scale` spacings. Missing samples
 *  sit on the baseline. Null when the grid has no height at all. */
export function joyLines(grid: (number | null)[][], w: number, h: number, scale: number): { base: number; pts: [number, number][]; vals: (number | null)[]; lo: number; hi: number }[] | null {
  const all = grid.flat().filter((v): v is number => v !== null && Number.isFinite(v));
  if (!all.length) return null;
  let lo = Infinity, hi = -Infinity;
  for (const v of all) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const range = Math.max(1, hi - lo);
  const rows = grid.length;
  const lift = scale;                          // spacings for the whole range
  const spacing = h / (rows - 1 + lift);
  const top = lift * spacing;
  return grid.map((row, r) => {
    const base = top + r * spacing;
    const cols = row.length;
    const pts = row.map((v, c): [number, number] => [(w * c) / Math.max(1, cols - 1), base - (v === null ? 0 : ((v - lo) / range) * lift * spacing)]);
    return { base, pts, vals: row, lo, hi };
  });
}

/** The ramp's colour for a height between the view's lowest and highest, or `ink` without a ramp. */
export function heightColor(v: number | null, lo: number, hi: number, ramp: string, ink: string): string {
  const cs = ramp.split(',').map((c) => c.trim()).filter(Boolean);
  if (!cs.length || v === null) return ink;
  const k = Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo)));
  return cs[Math.min(cs.length - 1, Math.floor(k * cs.length))];
}

/** A row's profile as a table: distance from the west edge in km and height, `n` rows. */
export function rowTable(vals: (number | null)[], widthKm: number, n = 12): { km: number; m: number | null }[] {
  const out: { km: number; m: number | null }[] = [];
  for (let i = 0; i < n; i++) {
    const c = Math.round((i / (n - 1)) * (vals.length - 1));
    out.push({ km: Math.round(((widthKm * c) / Math.max(1, vals.length - 1)) * 10) / 10, m: vals[c] === null ? null : Math.round(vals[c] as number) });
  }
  return out;
}

/** The colour of row r of `rows` on the ramp (back to front), or `ink` without one. */
export function rowColor(r: number, rows: number, ramp: string, ink: string): string {
  const cs = ramp.split(',').map((c) => c.trim()).filter(Boolean);
  if (!cs.length) return ink;
  return cs[Math.min(cs.length - 1, Math.floor((r / Math.max(1, rows)) * cs.length))];
}
