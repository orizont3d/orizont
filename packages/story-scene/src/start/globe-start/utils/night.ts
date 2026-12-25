// The start globe's night look: the day texture under the city lights, and the night clouds as patches. Constants
// shared with the shaders as uniforms; the helpers mirror the GLSL so they can be tested without WebGL.

/** Share of the day texture mixed in under the city lights on the night side (dark blue ocean "lit by the Moon"). */
export const NIGHT_DAY_FILL = 0.25;
/** Night clouds: the texture's alpha has a floor of ~53/255 (a grey veil); below LO nothing, above HI full. */
export const NIGHT_CLOUD_LO = 0.3;
export const NIGHT_CLOUD_HI = 0.75;
/** Terminator of the clouds' night weight: 0 on the day side (dot over EDGE_DAY), 1 on the night side. */
export const NIGHT_EDGE_DAY = 0.1;
export const NIGHT_EDGE_NIGHT = -0.2;

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The globe's night colour: city lights plus the attenuated day texture; `blend` is the day weight. */
export const nightFill = (night: number, day: number, blend: number, fill = NIGHT_DAY_FILL) => (night + day * fill) * (1 - blend) + day * blend;

/** Weight of the night treatment of the clouds at `light` = dot(normal, sun). */
export const cloudNightWeight = (light: number) => smoothstep(NIGHT_EDGE_DAY, NIGHT_EDGE_NIGHT, light);

/** Cloud alpha: the day side keeps opacity x texture alpha; the night side opacity x threshold(alpha), the floor gone. */
export const cloudAlpha = (texAlpha: number, opacity: number, light: number) => {
  const w = cloudNightWeight(light);
  return opacity * texAlpha * (1 - w) + opacity * smoothstep(NIGHT_CLOUD_LO, NIGHT_CLOUD_HI, texAlpha) * w;
};
