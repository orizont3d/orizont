// The lit zones' look: the heatmaps of the services and the food modules. Empty ramp = the module's own colours; the
// radius, intensity and opacity multiply the module's own values (1 = today). The services draw their groups as rings
// (one per cluster, its kinds as arcs, the count inside) or as the older lit zones ('glow').

export const HEAT = { ramp: '', radius: 1, intensity: 1, opacity: 1, services: 'rings' as 'rings' | 'glow' };
export type HeatLook = typeof HEAT;

/** The heatmap colour by density: the module's own stops, or the ramp (comma colours) spread from 0.25 to 1 over a
 *  transparent start in its first colour. */
export function heatColor(look: HeatLook, own: unknown[]): unknown[] {
  const ramp = look.ramp.split(',').map((c) => c.trim()).filter(Boolean);
  if (!ramp.length) return own;
  const stops = ramp.length === 1 ? [0.25, 1] : ramp.map((_, i) => 0.25 + (0.75 * i) / (ramp.length - 1));
  const colours = ramp.length === 1 ? [ramp[0], ramp[0]] : ramp;
  return ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', ...stops.flatMap((s, i) => [s, colours[i]])];
}

/** A zoom curve ['interpolate', ['linear'], ['zoom'], z, v, ...] with its values times k (1 = unchanged). */
export function scaleCurve(curve: unknown[], k: number): unknown[] {
  if (k === 1) return curve;
  return curve.map((v, i) => (i >= 3 && i % 2 === 0 && typeof v === 'number' ? v * k : v));
}
