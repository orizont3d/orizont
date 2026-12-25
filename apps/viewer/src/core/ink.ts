// The ink theme (M6, catalogue D9): paper-white walls, black edges, a screentone (dots, hatch or cross-hatch) laid on
// the walls by how much the real sun lights them, a paper basemap with double black road lines. The maths of the tone
// and the sun's direction in the map's local frame live here; the GL work is in three/city-layer.ts.

export interface Ink {
  enabled: boolean;
  /** Edge lines, in pixels (fat lines; 1 px core WebGL lines when 1). */
  lineWidth: number;
  lineColor: string;
  paper: string;
  tone: 'dots' | 'hatch' | 'cross';
  /** Screen pixels per tone cell. */
  toneScale: number;
  /** Shade below which a wall gets one, two or three tone steps (0 dark .. 1 lit). */
  thresholds: [number, number, number];
}
export const INK: Ink = { enabled: false, lineWidth: 1.2, lineColor: '#111111', paper: '#faf8f2', tone: 'dots', toneScale: 6, thresholds: [0.25, 0.55, 0.8] };

/** How many tone steps (0 none .. 3 darkest) a wall of this shade gets. */
export function toneLevel(shade: number, thresholds: [number, number, number]): number {
  return thresholds.reduce((n, t) => (shade < t ? n + 1 : n), 0);
}

/** The sun as a unit vector in local metres (x east, y north, z up) from its azimuth (from north, clockwise) and
 *  altitude, both in degrees. */
export function sunLocal(azimuth: number, altitude: number): [number, number, number] {
  const az = (azimuth * Math.PI) / 180, al = (altitude * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)];
}

/** The shade of a wall facing `normal` (unit, local frame): half ambient, half the sun; a sun below the horizon gives
 *  an even dusk shade. */
export function wallShade(normal: [number, number, number], sun: [number, number, number]): number {
  if (sun[2] <= 0) return 0.45;
  const d = Math.max(0, normal[0] * sun[0] + normal[1] * sun[1] + normal[2] * sun[2]);
  return 0.35 + 0.65 * d;
}
