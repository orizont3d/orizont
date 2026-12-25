// In the areas a step names (the forests of Hoia and Faget, a street) the trees the map already draws come forward:
// the same points of the trees module (the forests, the crowns seen from space, the mapped trees), in the same
// colours, drawn once more and denser, rising on the clip's clock. Nothing is added to the data and nothing is
// recoloured; it is an emphasis, to be said in the step's text ("the trees of Hoia and Faget"). No petition data is
// read here: the areas are given by the step. Pure numbers; map/tree-hero.ts draws them.
import type { Story } from './stories';
import { smooth, stepAt } from '../fx/step-clock';

export interface TreeHeroLook {
  enabled: boolean;
  /** Where the trees come forward: circles as [lng, lat, radius in metres]; none = everywhere. */
  areas: [number, number, number][];
  /** How dense the second drawing is, 0..1 (its opacity when fully risen). */
  strength: number;
  /** Seconds into the step before the rise, and its length; 0 seconds = there at once. */
  delay: number;
  seconds: number;
}
export const TREE_HERO: TreeHeroLook = { enabled: false, areas: [], strength: 0.5, delay: 0.4, seconds: 2.5 };

/** The trees module's layers that are drawn once more, back to front, each above its own. */
export const HERO_LAYERS = [
  { id: 'fx:tree-hero-forest', of: 'od:copaci-padure', before: 'od:copaci-coroane-glow' },
  { id: 'fx:tree-hero-crowns', of: 'od:copaci-coroane', before: 'od:copaci-glow' },
  { id: 'fx:tree-hero-trees', of: 'od:copaci-halo', before: 'od:copaci' },
] as const;

/** The rise `into` seconds into the step: 0 until `delay`, a smoothstep to 1 over `seconds`; 1 under reduced motion,
 *  where the look is off (nothing to wait for) and with no length. */
export function heroGain(look: Pick<TreeHeroLook, 'enabled' | 'delay' | 'seconds'>, into: number, reduced = false): number {
  if (!look.enabled || reduced || !(look.seconds > 0)) return 1;
  return smooth((into - Math.max(0, look.delay)) / look.seconds);
}

/** The rise at clip time `t`, from that step's `fx.treeHero`; 1 where the step does not ask for it (a look from the
 *  theme or a preset is then simply on). */
export function treeHeroAt(s: Pick<Story, 'steps'>, t: number, reduced = false): number {
  const st = stepAt(s, t);
  const f = st?.fx.treeHero as Partial<TreeHeroLook> | undefined;
  if (!st || !f?.enabled) return 1;
  return heroGain({ ...TREE_HERO, ...f, enabled: true }, st.into, reduced);
}

/** The second drawing's opacity at a rise `g`. */
export const heroOpacity = (look: Pick<TreeHeroLook, 'strength'>, g: number): number => Math.min(1, Math.max(0, look.strength)) * Math.min(1, Math.max(0, g));

/** The areas as one GeoJSON MultiPolygon (48-sided circles) for a `within` filter; null = no areas (everywhere).
 *  Areas with a bad number or no radius are left out. */
export function heroAreas(areas: TreeHeroLook['areas']): { type: 'MultiPolygon'; coordinates: [number, number][][][] } | null {
  const good = (areas ?? []).filter((a) => Array.isArray(a) && a.length >= 3 && a.every((v) => Number.isFinite(v)) && a[2] > 0 && Math.abs(a[1]) < 85);
  if (!good.length) return null;
  return { type: 'MultiPolygon', coordinates: good.map(([lng, lat, r]) => {
    const kx = 1 / (111320 * Math.cos((lat * Math.PI) / 180)), ky = 1 / 110574, ring: [number, number][] = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * 2 * Math.PI; ring.push([lng + Math.cos(a) * r * kx, lat + Math.sin(a) * r * ky]); }
    ring.push(ring[0]);
    return [ring];
  }) };
}

/** The filter of a second drawing: its layer's own filter and, with areas, the points inside them. */
export function heroFilter(own: unknown, areas: TreeHeroLook['areas']): unknown {
  const g = heroAreas(areas);
  const within = g ? ['within', g] : null;
  if (own && within) return ['all', own, within];
  return own ?? within ?? null;
}

// The rise the map reads (set by the clip's clock, fx/clock.ts, for Play and the export); 1 outside a clip.
let gain = 1;
let listener: ((g: number) => void) | null = null;
export const treeHeroNow = () => gain;
export function setTreeHero(g: number) { const v = Math.min(1, Math.max(0, g)); if (v === gain) return; gain = v; listener?.(v); }
export function onTreeHero(fn: ((g: number) => void) | null) { listener = fn; }
