// The first stars as the Sun sinks. The catalogue, the dome and the
// limiting magnitude are the ground sky's (three/ground-sky-layer.ts, three/sky-dome.ts: real stars, the place's own
// night light deciding how many show); here only the dusk's share, a pure function of the Sun's altitude, so a frame is
// a function of its clock (the export's) and reduced motion changes nothing (the stars do not twinkle).
export interface StarsLook {
  enabled: boolean;
  /** The Sun's altitude (degrees, negative = under the horizon) where the first stars show ... */
  from: number;
  /** ... and where all the catalogue's visible ones are out (astronomical dusk is -18; a city sky is done by -12). */
  full: number;
  /** The place's night light as the sky's glow 0..1 (three/sky-dome.ts limitingMagnitude): a city centre lets ~4.6 mag
   *  through, a dark sky 6.4. An estimate, not a measurement (said in the note); null = the catalogue's own 5.5. */
  glow: number | null;
  /** False = the Moon is not drawn among the stars (its light stays, fx.light.moon). */
  moonDisc: boolean;
  /** The stars drawn with a glint and `boost` times bigger and brighter. Off and 1 by default: the other days' stars as
   *  they were. */
  glint: boolean;
  boost: number;
  /** The twinkle: +- this share of the brightness (stronger near the horizon), its phase the star's own; none under reduced motion. */
  twinkle: number;
  /** The constellations' figures between the real stars (constellations.json). */
  figures: boolean;
  /** Sharp gaussian points by magnitude, fast slight scintillation, the
   *  horizon's extinction; replaces the glint's soft halos. Off by default. */
  realistic: boolean;
}
export const STARS: StarsLook = { enabled: false, from: -4, full: -12, glow: 0.35, moonDisc: true, glint: false, boost: 1, twinkle: 0.15, figures: false, realistic: false };

/** A star's twinkle phase from its direction alone (the same every frame and every export). */
export function starPhase(v: [number, number, number]): number {
  const x = Math.sin(v[0] * 127.1 + v[1] * 311.7 + v[2] * 74.7) * 43758.5453;
  return (x - Math.floor(x)) * Math.PI * 2;
}

/** The stars' share at a Sun altitude: 0 at `from` and above, 1 at `full` and below, smooth between. */
export function starsShare(altitude: number, look: Pick<StarsLook, 'from' | 'full'> = STARS): number {
  if (!(look.from > look.full)) return altitude <= look.from ? 1 : 0;
  const t = Math.max(0, Math.min(1, (look.from - altitude) / (look.from - look.full)));
  return t * t * (3 - 2 * t);
}
