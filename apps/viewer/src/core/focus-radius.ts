// fx.focusRadius (after a cursor-radius building highlight): the buildings within a radius of a point (the
// cursor) are the accent, the rest dimmed, with a soft edge: "what is around me". Pure: the weight at a distance and
// the MapLibre colour expression that uses the style's `distance` to a point.
import type { ExpressionSpecification } from 'maplibre-gl';

export interface FocusRadiusLook { enabled: boolean; /** Metres around the point that are fully accent. */ radius: number; /** Metres over which the accent fades to the dim colour. */ feather: number; accent: string; dim: string }
export const FOCUS_RADIUS: FocusRadiusLook = { enabled: false, radius: 150, feather: 80, accent: '#ffb454', dim: '#3a4452' };

/** 1 inside the radius, 0 beyond radius + feather, a smoothstep between. */
export function focusWeight(distance: number, radius: number, feather: number): number {
  if (!Number.isFinite(distance)) return 0;
  if (distance <= radius) return 1;
  if (feather <= 0 || distance >= radius + feather) return 0;
  const t = (distance - radius) / feather;
  return 1 - t * t * (3 - 2 * t);
}

/** A fill-extrusion-color expression: accent within the radius, the dim colour beyond radius + feather, interpolated
 *  between, by the distance from `point` ([lng, lat]) in metres. Rebuild it when the point moves. */
export function focusColorExpression(point: [number, number], look: FocusRadiusLook = FOCUS_RADIUS): ExpressionSpecification {
  const d: ExpressionSpecification = ['distance', { type: 'Point', coordinates: point }];
  return ['interpolate', ['linear'], d, look.radius, look.accent, look.radius + Math.max(look.feather, 1), look.dim];
}

/** The look from a theme's fx block (`fx.focusRadius`, own defaults, off), completed and kept in range. */
export function focusRadiusOf(fx: unknown): FocusRadiusLook {
  const l = { ...FOCUS_RADIUS, ...(((fx as { focusRadius?: Partial<FocusRadiusLook> } | undefined)?.focusRadius) ?? {}) };
  l.radius = Math.max(10, Number(l.radius) || FOCUS_RADIUS.radius);
  l.feather = Math.max(0, Number(l.feather) || 0);
  return l;
}
