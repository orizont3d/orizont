// The final globe's skin in 2D: the start globe's SKIN_FRAG (three/space-shaders.ts) as a
// pure function, so the clip's mini-globe and its ending show the same planet as the start screen: the day side
// desaturated, the lights of Black Marble 2016 only where it is night (the moonlit land cut by the same knee), the warm
// aura, the dusk band and the rim. No clouds (the clip turns them off), no water mask and so no glint (the 2D twin
// is small; the start globe has both). Colours are 0-1.

export type RGB = [number, number, number];

/** The final globe's palette. */
export const GLOBE_LOOK = {
  warm: '#ff952f', rim: '#8fb8e0', core: '#fff4e6', label: '#c8d4e6', labelStrong: '#f2f6fb', space: '#03060c',
  live: '#00f6ff', liveDeep: '#00a3b0',
  saturation: 0.7, exposure: 0.85, lightsGlow: 0.8,
} as const;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lum = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

/** The knee that keeps the lights of the night texture and drops the moonlit land (the shader's, the glow's). */
export const lightsOnly = (c: RGB): RGB => { const k = smooth(0.12, 0.35, lum(c)); return [c[0] * k, c[1] * k, c[2] * k]; };

/** The day texture as the final globe shows it: desaturated, a little under-exposed (rule B: only the data shines). */
export function dayGrade(c: RGB, saturation: number = GLOBE_LOOK.saturation, exposure: number = GLOBE_LOOK.exposure): RGB {
  const l = lum(c);
  return [(l + (c[0] - l) * saturation) * exposure, (l + (c[1] - l) * saturation) * exposure, (l + (c[2] - l) * saturation) * exposure];
}

/** One point of the skin. `d` = cosine of the sun's angle there (dot of the normal and the sun), `mu` = cosine of the
 *  view angle (1 at the disc's centre, 0 at the limb). */
export function skinColour(day: RGB, night: RGB, _aura: number, d: number, _mu: number, _warm: RGB, _rim: RGB, _lightsGlow: number = GLOBE_LOOK.lightsGlow, sea = 0): RGB {
  // The original globe, as the shader: the two textures as they are, blended on a soft terminator.
  const lit = smooth(-0.2, 0.2, d);
  // C-18: the clip's globe shows the NIGHT face (no moment: crescentSun), and the night texture holds the sea at ~(4, 6, 21) / 255,
  // i.e. black: the sea did not read as sea in any clip. `sea` (0-1, the water mask) adds a deep blue on the dark side, under the
  // lights (they stay), so the ocean is coloured as on the day side but dim; the day side is untouched.
  const k = sea * (1 - lit);
  return [night[0] + (day[0] - night[0]) * lit + SEA_NIGHT[0] * k, night[1] + (day[1] - night[1]) * lit + SEA_NIGHT[1] * k, night[2] + (day[2] - night[2]) * lit + SEA_NIGHT[2] * k];
}

/** The sea on the globe's dark side: the day sea's blue (30, 59, 115) at about a quarter of its light. */
export const SEA_NIGHT: RGB = [0.03, 0.065, 0.13];

/** '#rrggbb' as 0-1. */
export function hexRgb(hex: string): RGB {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** The sun for a clip's globe without a moment: behind the planet, 150 degrees east of the place, so the night face
 *  looks at the camera with a thin lit crescent on the eastern limb (deterministic, the same in every clip). */
export function crescentSun(lng: number, lat: number): { lng: number; lat: number } {
  return { lng: ((lng + 150 + 540) % 360) - 180, lat: -lat * 0.3 };
}
