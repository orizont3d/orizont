// The city's light, cheap and physical-ish: MapLibre has one directional light for the extrusions, so the "sky" and
// "ground" of a hemisphere light are mixed into its colour, a low sun gets a raking boost, and an exposure scales
// it all. At night, the lit windows take a colour-temperature range in kelvin and a scale on their share. Every
// default reproduces the light as it was (a test holds that).

/** Black-body colour of a temperature in kelvin, as '#rrggbb' (Tanner Helland's fit, 1000-40000 K). */
export function kelvinToHex(k: number): string {
  const t = Math.min(40000, Math.max(1000, k)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** The day light's intensity and the weight of the sky / ground tints, for a sun `altitude` (degrees) and its day
 *  share. `raking` boosts a low sun (5-30 degrees), the hemisphere weight tints the light, `exposure` scales. */
export function dayLight(altitude: number, day: number, fx: { dayIntensity: number; dayGain: number; rakingBoost: number; exposure: number }): number {
  const low = altitude > 0 ? 1 - Math.min(1, Math.max(0, (altitude - 5) / 25)) : 0;
  const raking = altitude > 5 ? fx.rakingBoost * low : 0;
  return Math.min(1, (fx.dayIntensity + fx.dayGain * day + raking) * fx.exposure);
}

/** The lit windows' share after the scale (clamped 0..1). */
export const windowShare = (share: number, scale: number) => Math.min(1, Math.max(0, share * scale));

/** The altitude the shading uses,
 *  never under `minAltitude` degrees while the sun is up (45: the default altitude of Esri's and GDAL's hillshade; 0 =
 *  the real one); the azimuth stays the sun's. */
/** The share of the day colour at a solar altitude (0 under -6 degrees, 1 from +2, smooth between). */
export const dayShare = (alt: number, dayFrom = 2) => { const k = Math.min(1, Math.max(0, (alt + 6) / (dayFrom + 6))); return k * k * (3 - 2 * k); };
export const litAltitude = (altitude: number, fx: { minAltitude?: number }) => (altitude > 0 ? Math.max(altitude, fx.minAltitude ?? 0) : altitude);
