// The atmosphere of the map, driven by one clock: the real sun position gives the light, the sky and fog
// colours, and the warm halo on the streets that comes up as the sun goes down. Every value is a function of the
// sun's altitude at the place and moment shown, so the time slider and a story's `t` move the whole scene.
import { deferSky } from './fly-out-look';
import { withSunward } from './aerial-sun';
import { dayLight, litAltitude } from '../core/light';
import { daySky, twilightSky } from '../core/twilight-sky';
import type { Map as MLMap } from 'maplibre-gl';
import { getMoonIllumination, getMoonPosition, getPosition } from 'suncalc';
import type { LightSpecification as LightSpec } from 'maplibre-gl';
import { eclipseAt } from '../core/eclipse';
import { placeTime } from '../core/time';
import type { Place, SkyPalette, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { parseHex } from '../core/color';
import { realismLightAt, realismLightLook, skyPalette } from '../core/realism-light';
export { METRE_STOPS, metresToPixels } from '../core/street';

export interface Sun {
  /** Degrees above the horizon (negative at night). */
  altitude: number;
  /** Degrees from north, clockwise. */
  azimuth: number;
  /** 0 at night, 1 in full day. */
  day: number;
  /** 0 by day, 1 at night: the weight of the street lights. */
  night: number;
  /** Golden hour weight: the sun low and warm. */
  golden: number;
  /** The share of the Sun's disc hidden by the Moon; absent or 0 outside an eclipse. */
  eclipse?: number;
  /** The real Moon from the place, degrees, and its lit share 0..1. */
  moon?: { altitude: number; azimuth: number; lit: number };
}

/** The warm colour of the theme (sun, lights, halo): the original globe's amber, never a hard-coded orange. */
// A theme may give the light its own sun colour (fx.light.sunColor); ui.sun is an interface token held to 3:1 on
// the panels, too dark for light (a dark amber tinted the sunset red)
export const warm = (theme?: Theme) => ((theme?.fx as { light?: { sunColor?: string } } | undefined)?.light?.sunColor) ?? theme?.ui?.sun ?? '#ffd166';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0 below `a`, 1 above `b`, smooth in between. */
export const smoothstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Where the sun is for the place at the local time (or now), and what that means for the scene. */
export function sunAt(place: Place, t?: string): Sun {
  const instant = t ? placeTime(t, place.timezone) : new Date();
  // suncalc 2 returns degrees: altitude above the horizon, azimuth from north, clockwise.
  const pos = getPosition(instant, place.center[1], place.center[0]);
  const altitude = pos.altitude;
  const azimuth = ((pos.azimuth % 360) + 360) % 360;
  const day = smoothstep(6, 18, altitude);
  const night = 1 - smoothstep(-10, -2, altitude);
  const eclipse = altitude > 0 ? eclipseAt(instant, place.center[1], place.center[0]).obscured : 0;
  const mp = getMoonPosition(instant, place.center[1], place.center[0]);
  const moon = { altitude: mp.altitude, azimuth: ((mp.azimuth % 360) + 360) % 360, lit: getMoonIllumination(instant).fraction };
  return { altitude, azimuth, day, night, golden: Math.max(0, 1 - day - night), ...(eclipse > 0 ? { eclipse } : {}), moon };
}

// Colours: hex in, hex out, mixed in sRGB (enough for sky gradients).
const parse = (hex: string): [number, number, number] => parseHex(hex) ?? [0, 0, 0];
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

/** Weighted mix of colours, weights normalised. */
export function mix(colours: string[], weights: number[]): string {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return toHex(parse(colours[0]));
  const out = [0, 0, 0];
  colours.forEach((c, i) => { const rgb = parse(c); for (let k = 0; k < 3; k++) out[k] += (rgb[k] * weights[i]) / total; });
  return toHex(out);
}

const DEFAULT_SKY: Required<Pick<Theme, 'sky'>>['sky'] = {
  night: { sky: '#02030a', horizon: '#1a1f3a', fog: '#0d1624' },
  golden: { sky: '#1a3550', horizon: '#ffd166', fog: '#3a3a3a' },
  day: { sky: '#3d5878', horizon: '#8ea3c6', fog: '#5f7391' },
  'atmosphere-blend': 0.8,
};

/** The sky palette for this sun: night, golden hour and day mixed by their weights. */
export function skyFor(theme: Theme, sun: Sun): SkyPalette {
  // The sky's top, horizon and haze of his four presets mixed by the real
  // Sun's elevation (core/realism-light.ts, after slop-newyork, MIT): the same palette for MapLibre's sky, the
  // facades' glass, the water, the streets and the fog, and the twin of the sky the reflections are baked from.
  const rl = realismLightLook(theme);
  if (rl.enabled) return skyPalette(realismLightAt(sun.altitude, rl));
  // In twilight the sky's colours follow the real sun's depth below the horizon, when the look asks.
  const mode = fxOf(theme).twilightSky;
  const tw = mode ? twilightSky(sun.altitude) : null;
  if (tw) return { sky: tw.zenith, horizon: tw.horizon, fog: tw.horizon };
  // 'full' also draws the day and golden-hour sky from the real Sun (core/twilight-sky.ts daySky).
  if (mode === 'full') { const d = daySky(sun.altitude); return { sky: d.zenith, horizon: d.horizon, fog: d.fog }; }
  const sky = { ...DEFAULT_SKY, ...(theme.sky ?? {}) };
  const w = [sun.night, sun.golden, sun.day];
  const pick = (k: keyof SkyPalette) => mix([sky.night[k], sky.golden[k], sky.day[k]], w);
  return { sky: pick('sky'), horizon: pick('horizon'), fog: pick('fog') };
}

export function nightLight(sun: Sun, fx: { nightIntensity: number; nightColor: string; moon?: boolean }): LightSpec {
  const mo = fx.moon && sun.moon && sun.moon.altitude > 0 ? sun.moon : null;
  if (!mo) return { anchor: 'map', position: [1.3, 210, 55], intensity: fx.nightIntensity, color: fx.nightColor };
  const k = mo.lit * Math.sin((Math.min(mo.altitude, 60) * Math.PI) / 180);
  return { anchor: 'map', position: [1.3, mo.azimuth, Math.max(30, 90 - mo.altitude)], intensity: fx.nightIntensity * (1 + 0.8 * k), color: mix([fx.nightColor, '#c9d6ff'], [1 - 0.5 * k, 0.5 * k]) };
}

/** Light (shadows on 3D buildings): from the sun by day, warm and low at golden hour, faint and overhead at night. */
export function applyLight(m: MLMap, sun: Sun, theme?: Theme) {
  // At night a low, cool light from the side (the city glow, the moon): walls and roofs read apart, edges show.
  const fx = fxOf(theme).light;
  // `neutral`, the light white at every hour,
  // the sun's height and direction in the shading alone, no warm or night tint on the walls.
  // The light's height floored at fx.minAltitude (core/light.ts litAltitude), its direction the sun's.
  // No jump as the Sun crosses the horizon: night and day mixed between -1 and +2 degrees
  if (fx.neutral) {
    const k = Math.min(1, Math.max(0, (sun.altitude + 1) / 3)), e = k * k * (3 - 2 * k), lit = litAltitude(Math.max(sun.altitude, 0.01), fx);
    m.setLight({ anchor: 'map', position: [1.15, e > 0 ? sun.azimuth : 210, 55 + (90 - lit - 55) * e], intensity: fx.nightIntensity + (dayLight(lit, sun.day, fx) - fx.nightIntensity) * e, color: '#ffffff' });
    return;
  }
  if (sun.altitude <= 0) { m.setLight(nightLight(sun, fx)); return; }
  m.setLight({ anchor: 'map', position: [1.15, sun.azimuth, 90 - sun.altitude], intensity: dayLight(sun.altitude, sun.day, fx) * (1 - (sun.eclipse ?? 0)), color: lightColour(sun, theme) });
}

/** The colour of the light applyLight puts on the buildings for this sun: white by day (and always with `neutral`),
 *  warm at a low sun, the night light's after sunset. */
export function lightColour(sun: Sun, theme?: Theme): string {
  const fx = fxOf(theme).light;
  if (fx.neutral) return '#ffffff';
  if (sun.altitude <= 0) return String(nightLight(sun, fx).color ?? '#ffffff');
  const sunColour = mix(['#ffffff', warm(theme)], [sun.day + 0.2, sun.golden]);
  // The hemisphere's sky and ground tints mixed in (the sky more when the sun is high, the ground bounce when it
  // is low), a raking boost for a low sun, an exposure; with the defaults this is the light as it was.
  const h = fx.hemiIntensity;
  return h > 0 ? mix([sunColour, fx.hemiSky, fx.hemiGround], [1 - h, h * (0.4 + 0.6 * sun.day), h * (1 - sun.day) * 0.8]) : sunColour;
}

/** The light tints the buildings' colours on screen (a channel under 90 %), so a legend of their paint would not show
 *  the colours the map shows. */
export const lightTints = (sun: Sun, theme?: Theme): boolean => Math.min(...parse(lightColour(sun, theme))) < 230;

/** MapLibre's atmosphere by zoom: none at the globe's scales (the start globe and the end card draw their own
 *  rim over a starry sky; MapLibre's would paint the sky over the stars mid-switch), the theme's own from zoom 7, where
 *  every view of a story stands. */
export const atmosphereBlend = (blend: number) => ['interpolate', ['linear'], ['zoom'], 4.5, 0, 7, blend];

/** Sky and fog, seen at a high pitch and on the terrain. */
/** With the full sky and the Sun low (under ~12 degrees), the warm horizon climbs the sky and MapLibre's
 *  own blue atmosphere steps back, so the golden hour is not a noon sky with a warm rim. 0 by day, 1 at 4 degrees and
 *  under (to -1, then the twilight sky takes over). */
export function goldenWeight(mode: unknown, altitude: number): number {
  if (mode !== 'full' || altitude < -1) return 0;
  return 1 - smoothstep(4, 12, altitude);
}

/** The ground's haze without hue: the fog's own luminance as a cool-neutral grey, darker as the Sun
 *  lowers (x1 from 15 degrees, x0.55 at the horizon and under). Pure. */
export function neutralFog(fog: string, altitude: number): string {
  const [r, g, b] = parse(fog), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const d = 0.55 + 0.45 * smoothstep(0, 15, altitude), v = l * d;
  return toHex([v * 0.97, v, v * 1.04]);
}

export function applySky(m: MLMap, theme: Theme, sun: Sun) {
  const p = skyFor(theme, sun);
  const g = goldenWeight(fxOf(theme).twilightSky, sun.altitude);
  const blend = Number(theme.sky?.['atmosphere-blend'] ?? DEFAULT_SKY['atmosphere-blend']) * (1 - g);
  const fog = fxOf(theme).fog;
  const neutral = !!(fog as { neutral?: boolean }).neutral;
  const sky = {
    'sky-color': p.sky,
    'horizon-color': p.horizon,
    'fog-color': neutral ? neutralFog(p.fog, sun.altitude) : p.fog,
    'fog-ground-blend': haze.on ? 0.12 : fog.groundBlend,
    // neutral: the warm horizon stays the sky's own (the fog's share of it goes as the Sun lowers)
    'horizon-fog-blend': haze.on ? 0.95 : neutral ? fog.horizonBlend * (1 - g) : fog.horizonBlend + (0.92 - fog.horizonBlend) * g,
    'sky-horizon-blend': fog.skyHorizonBlend + (0.95 - fog.skyHorizonBlend) * g,
    // None at the globe's scales (the start globe's and the end card's sky behind it), the theme's from zoom 7.
    'atmosphere-blend': atmosphereBlend(blend) as never,
  };
  // The haze toward the sun (fx.aerial.sun, off by default): the fog and horizon colours by the camera's bearing.
  const out = haze.on ? sky : withSunward(m, sky, fxOf(theme).aerial, sun, warm(theme)) as typeof sky;
  if (!deferSky(m, out)) m.setSky(out);
}

/** Where the orthophoto ends, the map should not: a thicker atmospheric haze (MapLibre's own fog) so the distance,
 *  beyond the image's box, fades into mist. (Polygon rings around the box were tried: draped on the terrain they read as
 *  dark bands and cost frames.) */
export const haze = { on: false };
export function setOrthoHaze(m: MLMap, _place: Place, theme: Theme, on: boolean) {
  haze.on = on;
  for (let k = 0; k < 6; k++) if (m.getLayer(`fx:ortho-haze-${k}`)) m.removeLayer(`fx:ortho-haze-${k}`);
  if (on) m.setSky({ 'fog-color': (theme as { imageryFog?: string }).imageryFog ?? (theme.mode === 'dark' ? '#0a1620' : '#cfdbe0'), 'fog-ground-blend': 0.12, 'horizon-fog-blend': 0.95 });
}
