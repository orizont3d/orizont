// The cheap ambient occlusion part: a soft dark band on the ground at the foot of every building, from its OSM
// outline (MapLibre line, offset outwards, blurred), so the extrusions stand on the ground in the blue hour's
// diffuse light instead of floating. The sky view factor itself stays open. A drawing of occlusion, not a measure
// ('illustrative'). Pure: the band's paint from the look.
import { metresToPx } from './pressed-zone';

export interface ContactShadowLook { enabled: boolean; /** Band width on the ground (m). */ width: number; /** Darkness at the wall, 0..1. */ strength: number; color: string }
export const CONTACT_SHADOW: ContactShadowLook = { enabled: false, width: 5, strength: 0.4, color: '#06080c' };

/** MapLibre's paint for the band at latitude `lat`: width and offset in metres through the zooms (tiles' exterior
 *  rings are clockwise on screen, so a negative offset puts the band outside the wall), blurred over all its width. */
export function contactPaint(look: ContactShadowLook, lat: number) {
  const z = (k: number) => ['interpolate', ['exponential', 2], ['zoom'], 13, metresToPx(look.width * k, 13, lat), 22, metresToPx(look.width * k, 22, lat)];
  return { 'line-color': look.color, 'line-opacity': Math.min(1, Math.max(0, look.strength)), 'line-width': z(1), 'line-offset': z(-0.5), 'line-blur': z(1) };
}
