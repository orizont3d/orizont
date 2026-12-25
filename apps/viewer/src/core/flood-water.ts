// fx.floodWater: the water drawn inside ONE official flood extent (fx.waterMirror.extent, the place's `flood-anar`
// source) as a surface with visible depth. Off by default, and mounted only on a visit that carries `?f=apa-z26`;
// without both, the extent keeps the flat surface of core/official-flood.ts extentLook.
//
// What the surface shows, and where each part comes from:
//  1. COLOR = the official depth class of the polygon (pipeline BANDS: under 0.5 m, 0.5 to 1 m, 1 to 2 m, over 2 m), one
//     sequential blue ramp, deeper = darker. The classes are steps, never blended into a gradient: the source gives
//     classes, a smooth depth would be invented. A polygon that is flooded but has no depth value takes a neutral gray
//     that is not on the ramp (shown as shallow it would be a made-up depth).
//  2. VISIBLE DEPTH = the ground shows through shallow water and less through deep water: the opacity per class by
//     Beer-Lambert absorption over the class's representative depth (its midpoint; the open class "over 2 m" at its
//     lower bound, so nothing deeper than the source says is implied). Never more than EXTENT_MAX_OPACITY.
//     No screen-space refraction: a MapLibre custom layer cannot read the frame under it without a copy of the map.
//  3. REFLECTION = the mirrored sky of the moment (three/water-mirror.ts, the project's own) ADDED to the class color as
//     a low share, never mixed in as a mirror: after the wet-ground technique of
//     Threejs-Punk (MIT), where the planar reflection is written into the emissive at a strength of 0.08, "a hint of
//     neon, not a chrome floor". The light is added as a screen blend (it only lightens and cannot clip), the same
//     light for every class, so the order of the classes holds under any sky and their steps shrink by at most the
//     added share (flood-water.test.ts measures it); `reflectMax` caps the share.
//  4. WAVES = the project's LEAN wave field (three/lean-water.ts, after the water of slop-newyork, MIT) at a
//     small share: they bend the reflection and the glint only, never the class color. Under reduced motion the field
//     is frozen (no animation); `waves: 0` gives a flat surface.
//  5. WET BANK = a thin, soft, dark band along the outside of the official limit (a MapLibre line layer, a few meters:
//     about two pixels of the 2 m source raster). 0 turns it off; the official outline stays on top of everything.
//  6. QUALITY = four tiers by the map's quality level (map/quality.ts), in the spirit of Threejs-Punk's performance
//     knobs (mirror resolution scale, mirror frame skip); the flat 2D map gets fill layers with the same ramp.
// Everything here is pure (no three, no map): the shader of three/water-mirror.ts and the TSL nodes of
// three/flood-water-tsl.ts compute the same numbers, and the tests hold them to this file.
import { EXTENT_MAX_OPACITY, FLOOD_SOURCE, NO_DEPTH_BAND, type ReturnPeriod } from './official-flood';
import { storyFlagOn } from './story-flags';

/** The visit's flag: without `?f=apa-z26` the surface is never drawn, whatever a step asks. */
export const FLOOD_WATER_FLAG = 'apa-z26';
/** A second flag for looking at it before any story asks: with `?f=apa-z26,apa-z26-demo` every step whose water is
 *  drawn inside an extent gets the surface with the defaults (or the panel's values), as if it had turned it on. */
export const FLOOD_WATER_DEMO_FLAG = 'apa-z26-demo';
const flagsOf = (search: string | null | undefined) => new URLSearchParams(search ?? '').getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase());
export const floodWaterFlagged = (search: string | null | undefined): boolean => flagsOf(search).includes(FLOOD_WATER_FLAG);
export const floodWaterDemo = (search: string | null | undefined): boolean => floodWaterFlagged(search) && flagsOf(search).includes(FLOOD_WATER_DEMO_FLAG);
// Read once, as the page opens, before the app rewrites the link (as core/dish-morph-flag.ts does).
const first = typeof location !== 'undefined' ? { on: floodWaterFlagged(location.search), demo: floodWaterDemo(location.search) } : { on: false, demo: false };
/** On with the link's flag, or when the open story asks for it in its `flags`. */
export const floodWaterFlagOn = () => first.on || storyFlagOn(FLOOD_WATER_FLAG);
export const floodWaterDemoOn = () => first.demo;

/** The official depth classes (pipeline/sources/flood_anar.py BANDS), meters; `to` null = open. */
export const DEPTH_CLASSES: readonly { from: number; to: number | null; en: string; ro: string }[] = [
  { from: 0, to: 0.5, en: 'under 0.5 m', ro: 'sub 0,5 m' },
  { from: 0.5, to: 1, en: '0.5 to 1 m', ro: '0,5 - 1 m' },
  { from: 1, to: 2, en: '1 to 2 m', ro: '1 - 2 m' },
  { from: 2, to: null, en: 'over 2 m', ro: 'peste 2 m' },
];
export const UNKNOWN_DEPTH = { en: 'depth not given', ro: 'adâncime nedată' } as const;

/** The depth a class stands for in the absorption: its midpoint; the open class at its lower bound. */
export const classDepth = (band: number): number => { const c = DEPTH_CLASSES[band]; return c ? (c.to === null ? c.from : (c.from + c.to) / 2) : 0; };

export interface FloodWaterLook {
  enabled: boolean;
  /** The depth ramp, shallow to deep (one hue, lightness ordered), and the gray of a polygon without a depth value. */
  c0: string; c1: string; c2: string; c3: string; unknown: string;
  /** Beer-Lambert: the absorption per meter, and the opacity of no water column / of an endless one. */
  absorb: number; opacityMin: number; opacityMax: number;
  /** The reflection added to the class color: its share seen from straight above, at a grazing view, and its cap. */
  reflectBase: number; reflect: number; reflectMax: number;
  /** 0..1: the share of the LEAN wave field's slope and of the small ripples the surface keeps (0 = flat). */
  waves: number; ripple: number;
  /** The most the sun's glint adds (0 = none). */
  glint: number;
  /** The mirrored city in the flood water. Off: a hazard map is a scenario, not a simulated event. */
  city: boolean;
  /** The wet bank: its width in meters outside the official limit (0 = none), its color and opacity. */
  bank: number; bankColor: string; bankOpacity: number;
  /** 'auto' follows the map's quality level; 'full' and 'lite' pin the first and the last tier. */
  quality: 'auto' | 'full' | 'lite';
}
// The ramp: ColorBrewer "Blues" (5 classes, without its lightest), Apache-2.0, as the module's own extents use.
export const FLOOD_WATER: FloodWaterLook = {
  enabled: false, c0: '#bdd7e7', c1: '#6baed6', c2: '#3182bd', c3: '#08519c', unknown: '#8a9099',
  absorb: 1.2, opacityMin: 0.65, opacityMax: EXTENT_MAX_OPACITY,
  reflectBase: 0.08, reflect: 0.22, reflectMax: 0.25, waves: 0.2, ripple: 0.3, glint: 0.15, city: false,
  bank: 4, bankColor: '#2b2f33', bankOpacity: 0.28, quality: 'auto',
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The opacity of a depth class (0..3), or of a polygon without a depth (the minimum: no column is claimed). */
export function classOpacity(band: number, look: Pick<FloodWaterLook, 'absorb' | 'opacityMin' | 'opacityMax'>): number {
  const hi = Math.min(EXTENT_MAX_OPACITY, clamp01(look.opacityMax)), lo = Math.min(hi, clamp01(look.opacityMin));
  if (!(band >= 0 && band < NO_DEPTH_BAND)) return lo;
  return lo + (hi - lo) * (1 - Math.exp(-Math.max(0, look.absorb) * classDepth(band)));
}

/** The share of the mirrored sky added at a view whose cosine with the surface's normal is `cosT` (1 = from above). */
export function reflectShare(cosT: number, s: Pick<FloodSurface, 'reflectBase' | 'reflect' | 'reflectMax'>): number {
  const k = Math.pow(1 - clamp01(cosT), 3);
  return Math.max(0, Math.min(s.reflectMax, s.reflectBase + (s.reflect - s.reflectBase) * k));
}

// ---- the tiers ----------------------------------------------------------------------------------------------------
export type FloodTier = 0 | 1 | 2 | 3;
export interface FloodTierSpec {
  /** Shares of the look's waves, ripples and glint that the tier keeps. */
  waves: number; ripple: number; glint: number;
  /** The mirrored sky's own target (false: the surface's analytic sky gradient, no extra pass that matters). */
  mirrorSky: boolean;
  /** The mirror target's share of the canvas, and how many frames one mirror render serves. */
  targetScale: number; frameSkip: number;
  note: string;
}
export const FLOOD_TIERS: Record<FloodTier, FloodTierSpec> = {
  0: { waves: 1, ripple: 1, glint: 1, mirrorSky: true, targetScale: 1 / 2, frameSkip: 1, note: 'full: mirrored sky at half resolution, waves, ripples, glint' },
  1: { waves: 1, ripple: 0, glint: 1, mirrorSky: true, targetScale: 1 / 3, frameSkip: 2, note: 'mirror at a third, every second frame; no ripples' },
  2: { waves: 0.5, ripple: 0, glint: 0.5, mirrorSky: true, targetScale: 1 / 4, frameSkip: 3, note: 'mirror at a quarter, every third frame; half the waves and the glint' },
  3: { waves: 0, ripple: 0, glint: 0, mirrorSky: false, targetScale: 1 / 4, frameSkip: 4, note: 'lite: flat surface, analytic sky, no glint; the depth classes and their opacity as at full quality' },
};
/** The tier for the map's quality level; an export draws at 0 (map/quality.ts gives 0 then). */
export function floodTier(level: number, quality: FloodWaterLook['quality'] = 'auto'): FloodTier {
  if (quality === 'full') return 0;
  if (quality === 'lite') return 3;
  return Math.max(0, Math.min(3, Math.round(Number.isFinite(level) ? level : 0))) as FloodTier;
}

/** What the surface's shader and layer read: the look resolved for a tier. Plain numbers and strings, so the layer can
 *  compare two of them and rebuild only on a change. */
export interface FloodSurface {
  tier: FloodTier;
  /** The five colors (classes 0..3, then the unknown gray) and their opacities. */
  ramp: [string, string, string, string, string];
  alpha: [number, number, number, number, number];
  reflectBase: number; reflect: number; reflectMax: number;
  waves: number; ripple: number; glint: number;
  city: boolean; mirrorSky: boolean; targetScale: number; frameSkip: number;
  /** Reduced motion: the wave field is frozen (the layer holds its clock at 0). */
  still: boolean;
}

export function floodSurface(look: FloodWaterLook, opts: { level?: number; reduced?: boolean } = {}): FloodSurface {
  const tier = floodTier(opts.level ?? 0, look.quality), t = FLOOD_TIERS[tier];
  const reflectMax = clamp01(look.reflectMax);
  return {
    tier,
    ramp: [look.c0, look.c1, look.c2, look.c3, look.unknown],
    alpha: [0, 1, 2, 3, NO_DEPTH_BAND].map((b) => +classOpacity(b, look).toFixed(4)) as FloodSurface['alpha'],
    reflectBase: Math.min(reflectMax, clamp01(look.reflectBase)), reflect: Math.min(reflectMax, clamp01(look.reflect)), reflectMax,
    waves: clamp01(look.waves) * t.waves, ripple: clamp01(look.ripple) * t.ripple, glint: clamp01(look.glint) * t.glint,
    city: look.city && tier < 3, mirrorSky: t.mirrorSky, targetScale: t.targetScale, frameSkip: t.frameSkip,
    still: !!opts.reduced,
  };
}

/** The surface's clock: the animation's seconds, or 0 when the field is frozen (reduced motion). */
export const floodClock = (seconds: number, still: boolean) => (still ? 0 : seconds);

// ---- the color, as the shaders compute it (linear light in, linear light out) --------------------------------------
export type RGB = [number, number, number];
export const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
export function hexToLinear(hex: string): RGB {
  const h = hex.replace('#', ''), f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  return [0, 2, 4].map((i) => srgbToLinear(parseInt(f.slice(i, i + 2), 16) / 255)) as RGB;
}
/** The band a shader reads from the vertex attribute: 0..3, anything else the unknown class (index 4). */
export const bandIndex = (band: number) => (band >= -0.5 && band < 3.5 ? Math.round(band) : NO_DEPTH_BAND);

/** One pixel of the surface: the class color plus the added reflection (`seen`: the mirrored sky there, linear) and the
 *  glint (`glint` 0..: the specular term before its cap, `sun` its color), with the class's opacity. */
export function floodPixel(s: FloodSurface, band: number, cosT: number, seen: RGB, glint = 0, sun: RGB = [1, 1, 1]): { rgb: RGB; alpha: number } {
  const i = bandIndex(band), data = hexToLinear(s.ramp[i]), share = reflectShare(cosT, s), g = Math.min(Math.max(0, glint), s.glint);
  // Added light as a screen blend, c + (1 - c) * light: it only lightens, never clips, and keeps the classes' order.
  return { rgb: data.map((c, k) => { const light = clamp01(seen[k] * share + sun[k] * g); return c + (1 - c) * light; }) as RGB, alpha: s.alpha[i] };
}
/** The pixel as the screen shows it over a ground color (sRGB 0..1): the canvas blends encoded values. */
export function onGround(px: { rgb: RGB; alpha: number }, ground: RGB): RGB {
  return px.rgb.map((c, k) => px.alpha * linearToSrgb(clamp01(c)) + (1 - px.alpha) * ground[k]) as RGB;
}
/** Relative luminance (WCAG) of an sRGB color 0..1. */
export const luminance = (c: RGB) => 0.2126 * srgbToLinear(c[0]) + 0.7152 * srgbToLinear(c[1]) + 0.0722 * srgbToLinear(c[2]);

/** CIE L* of a relative luminance. */
export const lightness = (y: number) => (y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y);

const CHECK_SKIES = ['#3f6fb5', '#cfe0ee', '#ffffff', '#e8a46f', '#0b1020'];
/** The data-color check of a look (run it on any look tuned in the panel): the smallest lightness step (CIE L*)
 *  between two neighboring depth classes as the screen shows them, over the same ground, across five skies (blue,
 *  hazy, overcast white, golden, night), views from above to grazing, and grounds from black to white; `glint` with
 *  the sun's glint at its cap too. Positive = deeper is always darker; under ~3 the classes start to merge.
 *  Why it can fail: the opacity grows with depth, so over a dark ground a strong added light on a transparent shallow
 *  class can come out darker than the deeper class beside it. Less reflection or a higher `opacityMin` repairs it. */
export function worstClassStep(look: FloodWaterLook): { plain: number; glint: number } {
  const s = floodSurface(look), sun = hexToLinear('#fff1d6'), skies = CHECK_SKIES.map(hexToLinear);
  const worst = (g: number) => {
    let w = Infinity;
    for (const ground of [0, 0.25, 0.5, 0.75, 1]) for (const sky of skies) for (const cosT of [1, 0.75, 0.5, 0.25, 0]) {
      const l = [0, 1, 2, 3].map((b) => lightness(luminance(onGround(floodPixel(s, b, cosT, sky, g, sun), [ground, ground, ground]))));
      for (let i = 0; i < 3; i++) w = Math.min(w, l[i] - l[i + 1]);
    }
    return +w.toFixed(2);
  };
  return { plain: worst(0), glint: worst(s.glint) };
}

// ---- the legend, the wet bank and the flat map --------------------------------------------------------------------
/** The legend's rows: the same colors the shader reads, seen from above with no reflection. */
export function depthLegend(look: Pick<FloodWaterLook, 'c0' | 'c1' | 'c2' | 'c3' | 'unknown'>, lang: 'en' | 'ro' = 'en'): { label: string; color: string; band: number }[] {
  return [...[look.c0, look.c1, look.c2, look.c3].map((color, band) => ({ label: DEPTH_CLASSES[band][lang], color, band })), { label: UNKNOWN_DEPTH[lang], color: look.unknown, band: NO_DEPTH_BAND }];
}

/** Pixels per meter on the map at a zoom and latitude (512 px tiles). */
export const pxPerMeter = (zoom: number, latDeg: number) => 2 ** zoom / (78271.51696 * Math.cos((latDeg * Math.PI) / 180));
export const BANK_LAYER = 'od:flood-water-bank';
/** The wet bank as a MapLibre line layer on the official polygons of one scenario: `width` meters wide, soft, pushed
 *  to the outside of each polygon (a negative line-offset is an outset), so it lies on the dry side of the official
 *  limit. Where two depth classes meet, the band falls inside the neighbor class, under the water. Null when off. */
export function bankLayer(rp: ReturnPeriod, look: Pick<FloodWaterLook, 'bank' | 'bankColor' | 'bankOpacity'>, latDeg: number) {
  if (!(look.bank > 0) || !(look.bankOpacity > 0)) return null;
  const px = (z: number, k: number) => +(look.bank * k * pxPerMeter(z, latDeg)).toFixed(3);
  const byZoom = (k: number) => ['interpolate', ['exponential', 2], ['zoom'], 10, px(10, k), 22, px(22, k)];
  return {
    id: BANK_LAYER, type: 'line' as const, source: FLOOD_SOURCE, 'source-layer': FLOOD_SOURCE, filter: ['==', ['get', 'rp'], rp],
    layout: { 'line-join': 'round' as const },
    paint: { 'line-color': look.bankColor, 'line-opacity': clamp01(look.bankOpacity), 'line-width': byZoom(1), 'line-blur': byZoom(0.6), 'line-offset': byZoom(-0.5) },
  };
}

/** The flat 2D map (the phone's `lite` map draws no three layer): one fill per depth class of the scenario, in the
 *  same colors and opacities, no reflection and no waves. The effect degrades to this; it is never dropped. */
export function liteLayers(rp: ReturnPeriod, look: FloodWaterLook) {
  const s = floodSurface(look, { level: 3 });
  return [0, 1, 2, 3, NO_DEPTH_BAND].map((band, i) => ({
    id: `od:flood-water-lite-${band}`, type: 'fill' as const, source: FLOOD_SOURCE, 'source-layer': FLOOD_SOURCE,
    filter: ['all', ['==', ['get', 'rp'], rp], ['==', ['get', 'band'], band]],
    paint: { 'fill-color': s.ramp[i], 'fill-opacity': s.alpha[i] },
  }));
}

// ---- the effect's sheet, in the format of core/fx-sheets.ts ----------------------------
// That file is not on this branch: the object below has the FxSheet shape (flood-water.test.ts checks every field), so
// it can be added to FX_SHEET_LIST as it is when the two branches meet. Nothing was measured on a GPU: every field is
// an estimate except the data-color safety, which the test of this file computes.
export const FLOOD_WATER_SHEET = {
  key: 'floodWater',
  hasFamily: true,
  category: 'relief',
  description: {
    en: 'The water inside one official flood extent: color by official depth class, the ground showing through shallow water, the sky added as a low reflection, calm waves, a wet bank.',
    ro: 'Apa din interiorul unei extinderi oficiale de inundație: culoare după clasa oficială de adâncime, terenul vizibil prin apa mică, cerul adăugat ca reflexie slabă, valuri calme, mal ud.',
  },
  cost: { value: 2, note: 'One extra pass at half resolution (the mirrored sky) and one surface shader over the extent; 3 with `city` on (the mirrored walls). Tiers 1 to 3 lower the target, skip mirror frames, then drop the pass.', basis: 'estimated' },
  dataColor: { safe: 'yes', note: 'The depth class color is the data. The reflection and the glint are added light, capped (reflectMax, glint) and the same for every class; with the defaults deeper is darker under every sky, view and ground checked (worstClassStep, flood-water.test.ts). A look tuned in the panel can break it (low opacityMin with a high reflectMax): run worstClassStep on it. Computed, not yet looked at on a screen.', basis: 'code' },
  lite: { kind: 'degrade', note: 'On the flat 2D map: one fill per depth class in the same colors and opacities (liteLayers), no reflection, no waves.', status: 'suggested' },
  liteSuggested: { kind: 'degrade', note: 'liteLayers(rp, look): the same ramp as fills; not wired to core/lite-fx.ts yet.' },
  reducedMotion: { mode: 'static', note: 'The wave field is frozen at the clock\'s 0: the same surface, no animation.', basis: 'estimated' },
  estimated: ['cost', 'lite', 'reducedMotion'],
} as const;
