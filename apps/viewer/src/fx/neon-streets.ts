// The halo part: the streets glowing at dusk, a soft wide halo under the basemap's roads, the main roads brighter
// than the side streets, only as dark as the hour allows (the lights' night weight). One light colour (the theme's
// warm light unless set): the lamps' kind per street is not in the data, so the class only sets how much glow,
// never the lamp. Illustrative. Pure: the paint from the look and the night weight.
import { metresToPx } from './pressed-zone';

export interface NeonStreetsLook { enabled: boolean; color: string; /** Halo width on a main road (m); side streets get half. */ width: number; /** Opacity at full night on a main road. */ gain: number }
export const NEON_STREETS: NeonStreetsLook = { enabled: false, color: '', width: 26, gain: 0.32 };

export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'] as const;
/** The share of the glow by OpenMapTiles road class: the main roads 1, down to the service roads. */
export const CLASS_GLOW: Record<(typeof ROAD_CLASSES)[number], number> = { motorway: 1, trunk: 1, primary: 1, secondary: 0.8, tertiary: 0.65, minor: 0.45, service: 0.25 };

export function neonPaint(look: NeonStreetsLook, fallback: string, night: number, lat: number) {
  const share = ['match', ['get', 'class'], ...ROAD_CLASSES.flatMap((c) => [c, CLASS_GLOW[c]]), 0];
  const w = (z: number) => metresToPx(look.width, z, lat);
  const width = ['*', share, ['interpolate', ['exponential', 2], ['zoom'], 12, w(12), 22, w(22)]];
  return {
    'line-color': look.color || fallback,
    'line-opacity': ['*', Math.max(0, Math.min(1, look.gain * night)), share],
    'line-width': width,
    'line-blur': width,
  };
}
