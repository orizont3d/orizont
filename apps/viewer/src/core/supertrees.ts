// A few stylised "Supertrees" (after Singapore's Gardens by the Bay: steel trunks clad in planting, a funnel canopy
// of radial ribs, lights on the rim at dusk). Illustrative (class S), never presented as a plan or a measured
// thing; the step's text says so. 3 to 5 trees, laid out on a golden-angle spiral around `centre` (default: the
// hero car park, OSM r/15471120) or at `at`, heights spread between `height` without randomness, so the same story
// draws the same trees (N7). The lights' twinkle is a function of the clip's clock, still under reduced motion.
// Pure here; three/supertrees-layer.ts draws them, map/supertrees.ts puts them on the map.
import { HERO_PARK } from './car-lift';

export interface SupertreesLook {
  enabled: boolean;
  /** How many (clamped to 3..5). */
  count: number;
  /** The spiral's centre [lng, lat]. */
  centre: [number, number];
  /** Explicit places [lng, lat] instead of the spiral (the first `count`). */
  at: [number, number][];
  /** The spiral's outer radius, metres. */
  spread: number;
  /** Their heights [lowest, tallest], metres (Gardens by the Bay: 25 to 50 m). */
  height: [number, number];
  trunk: string;
  planting: string;
  canopy: string;
  /** The rim lights' two colours. */
  lights: [string, string];
  /** The lights' twinkle 0..1 (0 = steady). */
  twinkle: number;
}
export const SUPERTREES: SupertreesLook = {
  enabled: false, count: 4, centre: HERO_PARK, at: [], spread: 34, height: [25, 42],
  trunk: '#6b5a7a', planting: '#3f7d3a', canopy: '#8c7aa0', lights: ['#ff7ad9', '#8fd8ff'], twinkle: 0.6,
};

export function supertreesLook(fx: Record<string, unknown> | undefined): SupertreesLook {
  return { ...SUPERTREES, ...((fx?.supertrees ?? {}) as Partial<SupertreesLook>) };
}

export interface Supertree { lng: number; lat: number; /** metres east / north of the centre */ x: number; y: number; h: number }

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** The trees: their places and heights, a pure function of the look. */
export function supertreesOf(look: SupertreesLook): Supertree[] {
  const n = Math.min(5, Math.max(3, Math.round(look.count)));
  const [c0, c1] = look.centre, [lo, hi] = look.height;
  // heights in a fixed shuffled order (tallest not always at the centre)
  const order = [0, 3, 1, 4, 2].filter((k) => k < n);
  return Array.from({ length: n }, (_, i) => {
    const h = lo + (hi - lo) * (n > 1 ? order[i] / (n - 1) : 1);
    const p = look.at[i];
    if (p) return { lng: p[0], lat: p[1], x: (p[0] - c0) * mLng(c1), y: (p[1] - c1) * M_LAT, h };
    const r = look.spread * Math.sqrt((i + 0.5) / n), a = i * GOLDEN + 0.6;
    const x = r * Math.cos(a), y = r * Math.sin(a);
    return { lng: c0 + x / mLng(c1), lat: c1 + y / M_LAT, x, y, h };
  });
}

/** A light's phase (radians), fixed per tree and light: the shader's twinkle offset. */
export const lightPhase = (tree: number, light: number) => ((tree * 7.13 + light * 2.399) % (Math.PI * 2));
/** A light's brightness 0..1 at `t` seconds (the shader's own formula); `still` = steady. */
export function lightAt(tree: number, light: number, t: number, twinkle: number, still = false): number {
  if (still || twinkle <= 0) return 1;
  return 1 - twinkle * (0.5 + 0.5 * Math.sin(t * 1.7 + lightPhase(tree, light)));
}
