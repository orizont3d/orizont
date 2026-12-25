// The UV lamp (after spatialthinklab): a light that brings the water under the streets out: inside its circle
// the map keeps its colours under a violet tint, outside it falls dark; live it follows the pointer, in a clip it sits
// at the centre and breathes. Pure: the radius at a time, so the export draws the same frame twice.
export interface UvLampLook { enabled: boolean; radius: number; dark: number; tint: string; breath: number }
export const UV_LAMP: UvLampLook = { enabled: false, radius: 220, dark: 0.82, tint: '#7c4dff', breath: 0.12 };

/** The lamp's radius at `t` seconds (CSS px): the look's, breathing by `breath` over a 6 s period; still when 0. */
export const lampRadius = (t: number, look: Pick<UvLampLook, 'radius' | 'breath'>) => look.radius * (1 + look.breath * Math.sin((t / 6) * 2 * Math.PI));
