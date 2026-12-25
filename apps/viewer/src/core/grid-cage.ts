// A rectangular 3D reference grid above the map (after a bathymetry scale cage): a grid of lines at a height
// over the ground, with a post at each corner and a tick at each grid line on the posts, so the eye can measure
// across and up. A drawing aid (a scale), no data. Pure geometry in local metres (x east, y north, z up) around the
// centre; three/grid-cage-layer.ts draws it. Read from theme.fx.gridCage (own defaults, off).
export interface GridCageLook { enabled: boolean; /** Half the side of the square, metres. */ half: number; /** Grid spacing, metres. */ spacing: number; /** Height of the grid over the ground at the centre, metres. */ height: number; color: string; opacity: number }
export const GRID_CAGE: GridCageLook = { enabled: false, half: 1000, spacing: 250, height: 300, color: '#ffffff', opacity: 0.55 };

/** The look from a theme's fx block, completed with the defaults and kept in sane ranges (the spacing divides the side
 *  into at most 40 cells, the half at least 50 m). */
export function gridCageOf(fx: unknown): GridCageLook {
  const raw = ((fx as { gridCage?: Partial<GridCageLook> } | undefined)?.gridCage) ?? {};
  const l = { ...GRID_CAGE, ...raw };
  l.half = Math.max(50, Number(l.half) || GRID_CAGE.half);
  l.spacing = Math.max(l.spacing > 0 ? l.spacing : GRID_CAGE.spacing, (l.half * 2) / 40);
  l.height = Math.max(0, Number(l.height) || 0);
  l.opacity = Math.min(1, Math.max(0, Number(l.opacity)));
  return l;
}

/** Line segments as a flat [x, y, z, x, y, z, ...] array. */
export function gridCageSegments(look: Pick<GridCageLook, 'half' | 'spacing' | 'height'>, z0 = 0): number[] {
  const { half, spacing, height } = look, top = z0 + height, out: number[] = [];
  const n = Math.round((half * 2) / spacing);
  const step = (half * 2) / n;
  for (let i = 0; i <= n; i++) {
    const v = -half + i * step;
    out.push(v, -half, top, v, half, top, -half, v, top, half, v, top);
  }
  // corner posts down to the ground, with a tick (a short cross-line) every spacing up the post
  for (const [cx, cy] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
    out.push(cx, cy, z0, cx, cy, top);
    const t = Math.min(spacing * 0.12, 40), sx = Math.sign(cx), sy = Math.sign(cy);
    for (let z = z0; z <= top + 1e-6; z += spacing) out.push(cx, cy, z, cx - sx * t, cy, z, cx, cy, z, cx, cy - sy * t, z);
  }
  return out;
}
