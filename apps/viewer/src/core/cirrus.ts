// "Cirrus": the original concept motorcycle of the ride, built in code (three/cirrus-bike.ts), no model
// file. Everything that moves on it is a pure function of the metres ridden, which are a pure function of the story's
// time (core/video-timeline.ts rideAt), so a seek gives the same picture as a straight run. This module is the numbers
// and the pure parts, free of Three.js, so they can be tested and read without a renderer.

/** The story's flag on a follow step with `vehicle: 'moto'`: the model drawn ('classic' = the first box-built one). */
export type BikeModelName = 'classic' | 'cirrus';
export const DEFAULT_BIKE_MODEL: BikeModelName = 'classic';
export const bikeModelOf = (m: unknown): BikeModelName => (m === 'cirrus' ? 'cirrus' : DEFAULT_BIKE_MODEL);

/** The vehicle is a concept, the route is the recorded track: shown wherever the motorcycle is. */
export const ILLUSTRATIVE_LABEL = 'Illustrative vehicle (concept design); the route is the recorded GPX track.';
/** The short form for a clip's corner line. */
export const ILLUSTRATIVE_SHORT = 'Illustrative vehicle';
/** Stage 4: the corner line in the clip's language (ui/clip-overlay.ts, on every step that rides the Cirrus). */
export const ILLUSTRATIVE_SHORT_OF: Record<'en' | 'ro', string> = { en: ILLUSTRATIVE_SHORT, ro: 'Vehicul ilustrativ' };

export const CIRRUS = {
  /** Metres. Length from nose to tail ~2.4 (stage 5: the shell closes over both wheels), wheelbase 1.46, wheel radius
   *  0.33; the tyres' radial depth (tyreF, tyreR) and, stage 5, their half widths (wide, block tread). */
  wheelbase: 1.46, R: 0.33, tyreF: 0.06, tyreR: 0.07, tyreWF: 0.085, tyreWR: 0.10,
  // Stage 5: the lit ring is the signature, a whole circle on the tyre's inner edge, read
  // from the side and from 3/4 front; inside it a metal rim lip, then the disc (left side), then the fixed band.
  ringR: 0.236, ringT: 0.012, bandR: 0.15, ticks: 12, glowR0: 0.15, glowR1: 0.30, rimLip: 0.012, disc: [0.165, 0.215] as const,
  width: 0.40, tailWidthK: 0.55, depth: 0.30, bevel: 0.05,
  seatZ: 0.80, tankZ: 0.98, bellyZ: 0.16,
  rotorSlowdown: 2.6,
  maxTriangles: 8000,
  /** Stage 5: a blue-black shell (glossy on the tank and the fairing's top, matte armour on the flanks), a black
   *  armoured suit, rubber, brushed metal, smoked glass, amber headlights. */
  color: { body: '#1B2430', panel: '#2C3A4A', tyre: '#121418', rider: '#191C22', metal: '#AEB7C0', glass: '#0C1118', eye: '#FFB54A', cyan: '#22D3EE', orange: '#FF8A3D', beam: '#FFF4D6' },
  emissive: { ring: 1.4, ringDim: 0.35, spine: 1.25, eye: 1.5, tail: 1.8, dorsal: 1.3, glow: 0.9, halo: 1.0, eyeHalo: 0.45, trail: 1.0, beam: 0.32, pool: 0.35 },
  /** Stage 5: the lights' level by the night (the layer's own 0 day .. 1 night): `day` + (1 - `day`) x night. At 0.62
   *  the brightest light (the ring's ticks, luminance 0.74 at night) stays at 0.46 by day, under the threshold: the
   *  lines read on the shell but do not burn; by golden hour (~0.5) they cross it, by night they are full. */
  lit: { day: 0.62 },
  /** Stage 5: the sky the shell reflects (no HDRI: a gradient from the ground through the horizon to the zenith, in
   *  the shader), day, golden hour (night ~0.5) and night, and the clear coat's strength. */
  sky: { dayZ: '#6F9CC8', dayH: '#D8E4EE', goldH: '#F2B27A', nightZ: '#070B14', nightH: '#1A2436', dayG: '#4A4E54', nightG: '#0A0C10', coat: 0.9, env: 0.85 },
  /** Stage 5: the contact shadow on the ground quad, a rounded rectangle's SDF under the machine and a darker
   *  ellipse under each tyre (after slop-newyork B6, MIT): its darkness by day and by night. */
  shadow: { day: 0.62, night: 0.4, half: [0.17, 0.98] as const, r: 0.14 },
  /** Stage 4: the pulse on the spine, a slow wave from the nose to the tail on the export's clock (anim-clock
   *  animSeconds, so a seek gives the same frame): the line breathes between `low` (under the bloom threshold) and the
   *  spine's multiplier (just over it); one wave per `period` seconds, one wavelength over the spine's length.
   *  Not under reduced motion (the line then stays at the spine's multiplier, as stage 3). Stage 5: the same wave on
   *  the two flank lines. */
  pulse: { period: 3.0, low: 1.0 },
  /** Stage 4: the headlight's cone on the road ahead (painted light on one ground quad, no three light): from the
   *  nose `length` m forward, half width `half0` at the nose to `half1` at the end, the quadratic fade of the car's
   *  own beam (vehicle-models.ts beamTexture); scaled by the night (0 by day, so it comes on towards the evening). */
  beam: { length: 6, half0: 0.16, half1: 1.2 },
  /** Stage 4: the rings' light on the road, one cyan pool under each wheel (so the ring reads from behind, where the
   *  tyre hides it): a Gaussian of `rx` across and `ry` along, on the same ground quad. */
  pool: { rx: 0.24, ry: 0.42 },
  /** The rim light on the dark surfaces (body, panels, rider): a cool pale edge where a surface turns away from the
   *  camera, so the machine reads as a shape and not a black cut-out. */
  rim: { color: '#9ED8E6', strength: 0.45, power: 2.6 },
  /** The light behind the tail: stage 4 a camera-facing streak; stage 5 a thin tall WALL of light, from the road up
   *  to `top` m over the tail bar's height (0.84), translucent, a brighter top edge, fading along its 7.6 m as
   *  along^fade; additive, on the same mesh and points (core/cirrus-pose.ts trailRibbon). */
  trail: { opacity: 0.5, taper: 0.25, height: 0.84, fade: 2, top: 0.12 },
} as const;

export const EVENING_BLOOM_THRESHOLD = 0.55;
export function luminance(hex: string, k: number): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const n = parseInt(hex.replace('#', ''), 16);
  const r = lin(((n >> 16) & 255) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  return k * (0.2126 * r + 0.7152 * g + 0.0722 * b);
}
/** How much of a light the bright pass keeps (0 none, 1 all) at `threshold`: the pass's own smoothstep. */
export function bloomsAt(hex: string, k: number, threshold = EVENING_BLOOM_THRESHOLD): number {
  const t = Math.min(1, Math.max(0, (luminance(hex, k) - threshold) / 0.25));
  return t * t * (3 - 2 * t);
}

/** The tyre's cross-section (stage 5, three/cirrus-bike.ts wheelGeometry): [radius, x across] from one bead to the
 *  other, `w` its half width, `t` its radial depth, `R` the wheel's outer radius. */
export function tyreProfile(w: number, t: number, R: number = CIRRUS.R): [number, number][] {
  return [[R - t, -w * 0.8], [R - t * 0.55, -w], [R - t * 0.12, -w * 0.93], [R - 0.004, -w * 0.62], [R, -w * 0.2], [R, w * 0.2], [R - 0.004, w * 0.62], [R - t * 0.12, w * 0.93], [R - t * 0.55, w], [R - t, w * 0.8]];
}

/** How far the machine must stand up when it
 *  banks `rollDeg` (either way) so its tyres touch the road and no more. It banks round its contact line on the
 *  ground, but a wide tyre rolls onto its shoulder: the shoulder would sink by its half width x sin(roll). The lowest
 *  point of each tyre's cross-section, turned with the bank, from the wheel's centre `R` over the ground. */
export function tyreLift(rollDeg: number): number {
  const a = (Math.abs(rollDeg) * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
  let low = 0;
  for (const [w, t] of [[CIRRUS.tyreWR, CIRRUS.tyreR], [CIRRUS.tyreWF, CIRRUS.tyreF]]) {
    for (const [r, x] of tyreProfile(w, t)) low = Math.min(low, (CIRRUS.R - r) * c - Math.abs(x) * s);
  }
  return -low;
}

/** The wheel's angle in radians after `d` metres on the track: d / R, never accumulated from frame steps. */
export const wheelAngle = (d: number, R: number = CIRRUS.R) => d / R;
/** The rear wheel's inner rotor turns slower, like a rotor behind the wheel. */
export const rotorAngle = (d: number) => wheelAngle(d) / CIRRUS.rotorSlowdown;

/** The rate at which a light on a lit ring reads as turning: ticks per full turn of the wheel. */
export const TICKS = CIRRUS.ticks;
