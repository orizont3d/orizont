// One light for everything a realism
// theme draws, after slop-newyork (MIT), js/lighting.js. His four time presets (golden, midday, twilight,
// midnight) are kept number for number and mixed continuously by the REAL Sun's elevation at the clip's place and
// moment, so no preset is ever picked by hand: the Sun's colour and strength, the hemisphere (a sky tint over a warm
// terracotta / limestone ground bounce), the sky's top and horizon, the haze, the physical sky's turbidity, Rayleigh
// and Mie terms, its exposure and night share, the windows' glow, the environment's weight and the canyon's bounce.
// Ours stay ours: where the Sun is (suncalc, core/sun.ts), the cloud cover (the hour's real weather, or the look's
// neutral cover without one), the ground's wetness (the real rain only, core/realism-max.ts groundWetness), the stars.
// Pure, tested (core/realism-light.test.ts); the GLSL twins are in three/realism-light-glsl.ts.
import { parseHex } from './color';
import { cascadePlan } from './sun-cascades';

export type PresetId = 'golden' | 'midday' | 'twilight' | 'midnight';

/** One of his presets, as written in js/lighting.js TIME_PRESETS. His `sunDir` is not kept (ours is the real Sun's),
 *  nor his `roadWetness` and `cloudCoverage` (ours come from the weather); they are listed in the tests as left out. */
export interface TimePreset {
  sunColor: string; sunIntensity: number;
  hemiSky: string; hemiGround: string; hemiIntensity: number;
  skyTop: string; skyHorizon: string; fogColor: string; fogDensity: number;
  interiorGlow: number; envIntensity: number; canyonBounce: number;
  turbidity: number; rayleigh: number; mieCoefficient: number; mieDirectionalG: number;
  cloudDensity: number; skyExposure: number; nightFactor: number;
}

export const TIME_PRESETS: Record<PresetId, TimePreset> = {
  golden: {
    sunColor: '#ffca92', sunIntensity: 5.8, hemiSky: '#9abbe6', hemiGround: '#c88a62', hemiIntensity: 1.48,
    skyTop: '#2c568c', skyHorizon: '#ebd1b5', fogColor: '#dcc5ae', fogDensity: 0.00024,
    interiorGlow: 0.48, envIntensity: 0.54, canyonBounce: 0.52,
    turbidity: 8.0, rayleigh: 2.8, mieCoefficient: 0.008, mieDirectionalG: 0.88, cloudDensity: 0.38, skyExposure: 0.148, nightFactor: 0,
  },
  midday: {
    sunColor: '#fff5e8', sunIntensity: 6.6, hemiSky: '#aad2ff', hemiGround: '#b89678', hemiIntensity: 1.58,
    skyTop: '#225ea8', skyHorizon: '#c8dff5', fogColor: '#c6dcf2', fogDensity: 0.00018,
    interiorGlow: 0.24, envIntensity: 0.58, canyonBounce: 0.58,
    turbidity: 6.5, rayleigh: 2.4, mieCoefficient: 0.006, mieDirectionalG: 0.86, cloudDensity: 0.35, skyExposure: 0.142, nightFactor: 0,
  },
  twilight: {
    sunColor: '#ff9466', sunIntensity: 3.1, hemiSky: '#4c6ca8', hemiGround: '#6e5048', hemiIntensity: 0.85,
    skyTop: '#102248', skyHorizon: '#b86b6c', fogColor: '#353c58', fogDensity: 0.00032,
    interiorGlow: 1.25, envIntensity: 0.36, canyonBounce: 0.32,
    turbidity: 9.5, rayleigh: 3.4, mieCoefficient: 0.010, mieDirectionalG: 0.90, cloudDensity: 0.42, skyExposure: 0.115, nightFactor: 0.28,
  },
  midnight: {
    sunColor: '#8cb0e8', sunIntensity: 1.45, hemiSky: '#263a62', hemiGround: '#382e36', hemiIntensity: 0.72,
    skyTop: '#060c1a', skyHorizon: '#182640', fogColor: '#0c1424', fogDensity: 0.00036,
    interiorGlow: 1.55, envIntensity: 0.30, canyonBounce: 0.18,
    turbidity: 4.0, rayleigh: 1.5, mieCoefficient: 0.004, mieDirectionalG: 0.80, cloudDensity: 0.25, skyExposure: 0.022, nightFactor: 0.86,
  },
};

/** The sky's night colour his dome fades to by `nightFactor`, and his haze layer's scale height (m). */
export const NIGHT_SKY = '#0b1528', FOG_HEIGHT_M = 900;
/** His sun shadows: two cascades of 2048 px, a normal bias of 0.05 m. */
export const CSM = { cascades: 2, size: 2048, normalBias: 0.05 } as const;

export interface RealismLightLook {
  enabled: boolean;
  /** The Sun's elevation (degrees) at which each preset is whole: midnight, twilight, golden, midday. His presets are
   *  named moods, not elevations, so these four numbers are ours: the end of nautical twilight, the Sun just under the
   *  horizon, the golden hour, a white Sun. Between two of them the presets are mixed (smoothly, no step). */
  anchors: [number, number, number, number];
  /** His light is tone mapped after (ACES); these shaders write the frame directly, so his light sum is scaled by this
   *  and passed through the display curve (gamma 2.2) in the shader. 0.44 puts a wall facing a white Sun at about 1. */
  exposure: number;
  /** The environment baked from the physical sky (three.js Sky, PMREM) for reflections, ambient light and the haze's
   *  colour; off = the same sky as two colours (its top and its horizon). */
  env: boolean;
  /** The Sun's shadows on the 3D layers: 'csm' = two cascades of shadow maps, 'field' = the height field as before. */
  shadows: 'csm' | 'field';
  /** The aerial haze in his numbers on the buildings' own shader (density by preset, 900 m scale height). */
  haze: boolean;
}

// The two parts made on the GPU (the baked sky, the cascades) are off until a Play says they hold; the sky's two
// colours and the height field are what the themes use meanwhile. What a CPU render (Mesa llvmpipe) showed:
// - the cascades: a roof's shadow through the packed depth and rlShadow falls where the Sun's ray puts it, the lit
//   ground does not shade itself; what is not exercised is handing the maps from one renderer to the others;
// - the baked sky: his exposures are set for HIS Sun heights (21 to 55 degrees up in every preset). With the real Sun
//   at 50 degrees the baked horizon matches the preset's (0.56 0.82 0.92 against 0.58 0.74 0.91); at 22 degrees it is
//   about a third of it, at 6 degrees a twentieth and grey, under the horizon near black. So the bake's exposure follows
//   the real elevation (skyExposureFor, from the same sky computed on the CPU, physicalSky) and the layers read the
//   baked sky only from 6 degrees up, whole from 16 (envShare), its two-colour twin under that.
export const REALISM_LIGHT: RealismLightLook = { enabled: false, anchors: [-12, -2, 6, 20], exposure: 0.44, env: false, shadows: 'field', haze: true };

/** The look as the theme writes it (fx.realismLight) over the defaults; read from the theme's own fx, as the Sun's
 *  shadows are (core/sun-shadows.ts). Off unless the theme turns it on: every other theme keeps its light. */
export function realismLightLook(theme?: { fx?: unknown }): RealismLightLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.realismLight;
  if (!over || typeof over !== 'object' || Array.isArray(over)) return { ...REALISM_LIGHT, anchors: [...REALISM_LIGHT.anchors] };
  const o = over as Partial<RealismLightLook>;
  const a = Array.isArray(o.anchors) && o.anchors.length === 4 && o.anchors.every((v) => typeof v === 'number') ? ([...o.anchors] as RealismLightLook['anchors']) : ([...REALISM_LIGHT.anchors] as RealismLightLook['anchors']);
  return { ...REALISM_LIGHT, ...o, anchors: a, shadows: o.shadows === 'csm' ? 'csm' : 'field' };
}

/** The look a quality level (core/quality.ts; 0 while exporting) can afford, without touching REALISM_LIGHT: the
 *  cascades fall back to the height field from level 2 (core/sun-cascades.ts cascadePlan); the baked sky stays (it is
 *  baked only when the Sun or the cover moves, ~0 per frame). A look that asks for neither (every published theme: env
 *  false, shadows 'field') comes back unchanged at every level. Pure. */
export function realismLightAtLevel(look: RealismLightLook, level: number): RealismLightLook {
  if (look.shadows !== 'csm' || cascadePlan(level)) return look;
  return { ...look, shadows: 'field' };
}

const ORDER: PresetId[] = ['midnight', 'twilight', 'golden', 'midday'];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };

/** The share of each preset at a solar elevation (degrees); they add up to 1, at most two are above 0. */
export function presetWeights(altitude: number, anchors: RealismLightLook['anchors'] = REALISM_LIGHT.anchors): Record<PresetId, number> {
  const w: Record<PresetId, number> = { golden: 0, midday: 0, twilight: 0, midnight: 0 };
  if (!(altitude > anchors[0])) { w.midnight = 1; return w; }
  if (altitude >= anchors[3]) { w.midday = 1; return w; }
  let i = 0;
  while (i < 2 && altitude >= anchors[i + 1]) i++;
  const t = smooth((altitude - anchors[i]) / Math.max(1e-6, anchors[i + 1] - anchors[i]));
  w[ORDER[i]] = 1 - t; w[ORDER[i + 1]] = t;
  return w;
}

// Colours are mixed as light is (linear), then written back as sRGB hex.
const toLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const toSrgb = (v: number) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(clamp01(c) * 255); };
/** '#rrggbb' as linear light, 0..1 per channel. */
export function linearOf(hex: string): [number, number, number] { const p = parseHex(hex) ?? [0, 0, 0]; return [toLinear(p[0]), toLinear(p[1]), toLinear(p[2])]; }
/** Linear light back to '#rrggbb'. */
export const hexOf = (c: readonly number[]) => `#${[0, 1, 2].map((k) => toSrgb(c[k]).toString(16).padStart(2, '0')).join('')}`;

/** The Sun's direct light by its real elevation: none once the disc is under the horizon (refraction: about -0.83
 *  degrees), whole from 1.5 degrees up. His midnight "sun" is a moon in a fixed place; ours draws no invented moon. */
export const sunGate = (altitude: number) => smooth((altitude + 0.9) / 2.4);

export interface RealismLight extends TimePreset {
  altitude: number;
  weights: Record<PresetId, number>;
  /** The Sun's strength as it lights: `sunIntensity` times the horizon gate (0 at night). */
  sunDirect: number;
}

const NUMBERS = ['sunIntensity', 'hemiIntensity', 'fogDensity', 'interiorGlow', 'envIntensity', 'canyonBounce', 'turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'cloudDensity', 'skyExposure', 'nightFactor'] as const;
const COLOURS = ['sunColor', 'hemiSky', 'hemiGround', 'skyTop', 'skyHorizon', 'fogColor'] as const;

/** The light of the moment: his presets mixed by the real Sun's elevation (degrees). */
export function realismLightAt(altitude: number, look: Pick<RealismLightLook, 'anchors'> = REALISM_LIGHT): RealismLight {
  const weights = presetWeights(altitude, look.anchors);
  const ids = ORDER.filter((id) => weights[id] > 0);
  const out = { altitude, weights } as RealismLight;
  for (const k of NUMBERS) out[k] = ids.reduce((s, id) => s + TIME_PRESETS[id][k] * weights[id], 0);
  for (const k of COLOURS) {
    const c = [0, 0, 0];
    for (const id of ids) { const l = linearOf(TIME_PRESETS[id][k]); for (let j = 0; j < 3; j++) c[j] += l[j] * weights[id]; }
    out[k] = hexOf(c);
  }
  out.sunDirect = out.sunIntensity * sunGate(altitude);
  return out;
}

/** The sky's palette of the moment (what map/atmosphere.ts skyFor hands to MapLibre's sky, the facades' glass, the
 *  water's mirror, the streets, the fog): his sky top, his horizon, his haze colour. */
export const skyPalette = (l: Pick<RealismLight, 'skyTop' | 'skyHorizon' | 'fogColor'>) => ({ sky: l.skyTop, horizon: l.skyHorizon, fog: l.fogColor });

/** The physical sky's clouds from the weather: the cover is the data's (0..1, the hour's real one or the look's own
 *  neutral cover without weather), the density his by preset. Nothing is added for rain: cover only. */
export function skyClouds(cover: number | null | undefined, l: Pick<RealismLight, 'cloudDensity'>, neutral = 0.4): { coverage: number; density: number } {
  const c = typeof cover === 'number' && Number.isFinite(cover) ? cover : neutral;
  return { coverage: clamp01(c), density: l.cloudDensity };
}

type V3 = readonly [number, number, number];
const RECIPROCAL_PI = 1 / Math.PI;

/** three.js' hemisphere light on a face whose normal has the vertical share `nz` (-1 down, 1 up): the ground's colour
 *  under, the sky's over (linear light). */
export function hemisphere(nz: number, sky: V3, ground: V3): [number, number, number] {
  const w = 0.5 * Math.max(-1, Math.min(1, nz)) + 0.5;
  return [ground[0] + (sky[0] - ground[0]) * w, ground[1] + (sky[1] - ground[1]) * w, ground[2] + (sky[2] - ground[2]) * w];
}

/** The factor a surface's colour is multiplied by (per channel, display space): the Sun (`ndl` its cosine on the face,
 *  `lit` 1 in the Sun, 0 in a cast shadow), the hemisphere and the environment's irradiance on that face (linear),
 *  summed as three.js does (Lambert: light / pi; the environment's irradiance as it is), scaled and passed through the
 *  display curve. The GLSL twin is rlLight (three/realism-light-glsl.ts). */
export function lightFactor(l: RealismLight, look: Pick<RealismLightLook, 'exposure'>, face: { ndl: number; nz: number; lit: number; env?: V3 }): [number, number, number] {
  const sun = linearOf(l.sunColor), h = hemisphere(face.nz, linearOf(l.hemiSky), linearOf(l.hemiGround)), env = face.env ?? [0, 0, 0];
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const sum = sun[k] * l.sunDirect * RECIPROCAL_PI * Math.max(0, face.ndl) * clamp01(face.lit) + h[k] * l.hemiIntensity * RECIPROCAL_PI + env[k] * l.envIntensity;
    out[k] = Math.pow(Math.max(0, sum * look.exposure), 1 / 2.2);
  }
  return out;
}

/** The sky as two colours along a direction whose vertical share is `up` (the twin of the baked environment, and what
 *  it falls back to): his glass reads the sky so, mix(horizon, top, clamp(up x 1.4)); under the horizon the ground's
 *  bounce. Linear light. */
export function skyAlong(up: number, l: Pick<RealismLight, 'skyTop' | 'skyHorizon' | 'hemiGround'>): [number, number, number] {
  const top = linearOf(l.skyTop), hor = linearOf(l.skyHorizon), gr = linearOf(l.hemiGround);
  const t = clamp01(up * 1.4), g = clamp01(-up * 4);
  return [0, 1, 2].map((k) => { const s = hor[k] + (top[k] - hor[k]) * t; return s + (gr[k] * 0.5 - s) * g; }) as [number, number, number];
}

/** The direction the haze takes its colour from: the view's own, lifted to just above the horizon (his aerial fog
 *  reads the baked sky there, the Sun's glow included). `d` is unit, z up. */
export function hazeDirection(d: V3): [number, number, number] {
  const z = Math.max(d[2], 0.015), n = Math.hypot(d[0], d[1], z) || 1;
  return [d[0] / n, d[1] / n, z / n];
}

/** His aerial haze between the eye and a point: the mean of exp(-z / H) along the ray times the distance and the
 *  density, the share of the sky's colour 1 - exp(-tau squared). Heights in metres above the ground. */
export function hazeAmount(distance: number, eyeZ: number, pointZ: number, density: number, height = FOG_HEIGHT_M): number {
  const ya = Math.max(pointZ, 0), yb = Math.max(eyeZ, 0), dy = yb - ya;
  const ea = Math.exp(-ya / height), eb = Math.exp(-yb / height);
  const mean = Math.abs(dy) > 1 ? ((ea - eb) * height) / dy : ea;
  const tau = density * distance * mean;
  return 1 - Math.exp(-tau * tau);
}

/** The windows' light at night by his interiorGlow, as a share of its twilight value (the hour the windows come on,
 *  where their brightness was tuned): 1.24 deep in the night, under 0.4 by day. 1 leaves them as they were (every
 *  other theme). */
export const windowGlow = (l: Pick<RealismLight, 'interiorGlow'> | null) => (l ? l.interiorGlow / TIME_PRESETS.twilight.interiorGlow : 1);

// The physical sky on the CPU, for one direction (three.js examples/jsm/objects/Sky.js, MIT: Preetham's
// daylight model as its shader writes it, clouds and the Sun's disc left out). Used to set the baked sky's exposure
// for the REAL Sun's height: his exposures are right for his Sun heights only (21 to 55 degrees up in his presets).
const TOTAL_RAYLEIGH = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
const MIE_CONST = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
/** The sky's radiance along `dir` for a Sun at `sun` (both unit, z up), before any exposure: the shader's texColor. */
export function physicalSky(dir: V3, sun: V3, l: Pick<RealismLight, 'turbidity' | 'rayleigh' | 'mieCoefficient' | 'mieDirectionalG'>): [number, number, number] {
  const sunE = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(Math.max(-1, Math.min(1, sun[2])))) / 1.5)));
  const zenith = Math.acos(Math.max(0, dir[2]));
  const inverse = 1 / (Math.cos(zenith) + 0.15 * Math.pow(93.885 - (zenith * 180) / Math.PI, -1.253));
  const cosTheta = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2];
  const rPhase = (3 / (16 * Math.PI)) * (1 + Math.pow(cosTheta * 0.5 + 0.5, 2));
  const g = l.mieDirectionalG, mPhase = (1 / (4 * Math.PI)) * ((1 - g * g) / Math.pow(1 - 2 * g * cosTheta + g * g, 1.5));
  const fade = Math.min(1, Math.max(0, Math.pow(1 - sun[2], 5)));
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const bR = TOTAL_RAYLEIGH[k] * l.rayleigh, bM = 0.434 * (0.2 * l.turbidity) * 10e-18 * MIE_CONST[k] * l.mieCoefficient;
    const fex = Math.exp(-(bR * 8400 * inverse + bM * 1250 * inverse));
    const scatter = sunE * ((bR * rPhase + bM * mPhase) / (bR + bM));
    let lin = Math.pow(scatter * (1 - fex), 1.5);
    lin *= 1 + (Math.pow(scatter * fex, 0.5) - 1) * fade;
    out[k] = (lin + 0.1 * fex) * 0.04 + [0, 0.0003, 0.00075][k];
  }
  return out;
}

const lum = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** The baked sky's exposure for the real Sun: his, times what brings the sky's own horizon (a quarter turn from the
 *  Sun, just above the ground) to the brightness of the moment's horizon colour; never under his, at most 30 times it. */
export function skyExposureFor(l: RealismLight, sun: V3): number {
  const k = Math.hypot(sun[0], sun[1]) || 1, side: V3 = [-sun[1] / k, sun[0] / k, 0];
  const d = hazeDirection([side[0], side[1], 0.04]);
  const baked = lum(physicalSky(d, sun, l)) * l.skyExposure, want = lum(linearOf(l.skyHorizon));
  return l.skyExposure * Math.min(30, Math.max(1, want / Math.max(baked, 1e-6)));
}
/** How much of the baked sky the layers read (the rest its two-colour twin): none with the Sun at 6 degrees and under
 *  (there the physical sky is grey and dim, and the exposure it would need turns its top a bright blue the moment's sky
 *  does not have), all of it from 16 degrees up. */
export const envShare = (altitude: number) => smooth((altitude - 6) / 10);
