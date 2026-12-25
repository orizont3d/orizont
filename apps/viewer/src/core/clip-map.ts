// What each scene of a clip keeps of the map, from the step's own
// `fx.clipMap`, read only while a clip plays or exports (map/clip-declutter.ts quietMap; the app's map keeps its own
// look): the basemap's lines and fills dimmed to `basemap` of their opacity (the water kept: it places the city), the
// relief's shading off (`relief: false`), the labels cut to what the scene needs (`labels`: 'places' the place names
// only, 'major' the major roads' names too, the clip's default; 'none'), and the legend card only where the scene needs
// it (`legend: false` hides it). Pure; out of the entry.
import type { Story, StoryStep } from './stories';

export interface ClipMap { /** Our own layers (`od:`) drawn at this share of their opacity, so several can sit together discreetly. */ ours?: number; basemap?: number; relief?: boolean; labels?: 'none' | 'places' | 'major' | 'nothing'; legend?: boolean; /** False hides every fill-extrusion layer, ours too (the buildings stay as the drawing's own patches). */ extrusions?: boolean; /** False hides the base map's own buildings (source-layer `building`), our layers kept. */ buildings?: boolean }

/** A step's clip map (null: as the clip always was). */
export const clipMapOf = (st: StoryStep | undefined): ClipMap | null => ((st?.fx as { clipMap?: ClipMap | null } | undefined)?.clipMap ?? null);

/** A layer's opacity (a number, nothing, or an expression) times k, still valid for MapLibre: a zoom curve at the top
 *  has its outputs scaled (a zoom expression cannot sit inside a product), anything else is multiplied. */
export function scaleOpacity(own: unknown, k: number): unknown {
  if (own === undefined || own === null) return k;
  if (typeof own === 'number') return own * k;
  if (Array.isArray(own) && (own[0] === 'interpolate' || own[0] === 'interpolate-hcl' || own[0] === 'interpolate-lab') && JSON.stringify(own[2]) === '["zoom"]') {
    return own.map((v, i) => (i > 3 && i % 2 === 0 ? scaleOpacity(v, k) : v));
  }
  if (Array.isArray(own) && own[0] === 'step' && JSON.stringify(own[1]) === '["zoom"]') {
    return own.map((v, i) => (i === 2 || (i > 2 && i % 2 === 0) ? scaleOpacity(v, k) : v));
  }
  return ['*', own, k];
}

const FADE = 0.4;
/** How visible the clip's legend card is at `t` (0..1): on the steps that do not hide it, fading in and out over FADE
 *  at the changes of step. */
export function legendAt(clip: Story, t: number): number {
  let start = 0;
  const on = clip.steps.map((st) => clipMapOf(st)?.legend !== false);
  for (let i = 0; i < clip.steps.length; i++) {
    const d = clip.steps[i].duration;
    if (t < start + d || i === clip.steps.length - 1) {
      if (!on[i]) {
        // Fading out over the first FADE of a hidden step after a shown one.
        return i > 0 && on[i - 1] ? Math.max(0, 1 - (t - start) / FADE) : 0;
      }
      return i > 0 && !on[i - 1] ? Math.min(1, (t - start) / FADE) : 1;
    }
    start += d;
  }
  return 1;
}
