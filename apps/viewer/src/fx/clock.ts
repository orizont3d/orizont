// The lot's effects on the clip's clock, one call per frame from ClipPreview (Play) and VideoExport (the
// export); null (a drive, no clip) puts every one back to its still state. Pure inputs: the story and `t`.
import type { Story } from '../core/stories';
import { lightsOnAt, setLightsOn } from './lights-on';
import { setTitlePass, titlePassAt } from './title-pass';
import { setShapeReveal, shapeRevealAt } from './shape-reveal';
import type { Lang } from '../core/types';
import { carLiftAt, setCarLiftFrame } from '../core/car-lift';
import { setTreeHero, treeHeroAt } from '../core/tree-hero';

// The theme's own looks (a preset, a tuned link): a step without its own entry uses them (set by fx/apply.ts).
let themeLooks: Record<string, unknown> = {};
export function setThemeEffectLooks(fx: Record<string, unknown>) { themeLooks = fx; }
/** The story with the theme's looks under each step's own (the step wins). */
const withTheme = (s: Pick<Story, 'steps'>) => ({ steps: s.steps.map((st) => ({ ...st, fx: { lightsOn: themeLooks.lightsOn, titlePass: themeLooks.titlePass, shapeReveal: themeLooks.shapeReveal, ...(st.fx ?? {}) } })) }) as Pick<Story, 'steps'>;

export function effectClock(s: Pick<Story, 'steps'> | null, t: number, reduced = false, lang: Lang = 'en') {
  const story = s && withTheme(s);
  setLightsOn(story ? lightsOnAt(story, t, reduced) : 1);
  setTitlePass(story ? titlePassAt(story, t, lang, reduced) : null);
  setShapeReveal(story ? shapeRevealAt(story, t, reduced) : null);
  // The landing pad and the car lift on the clip's clock (the step's own fx, not the theme's)
  setCarLiftFrame(s ? carLiftAt(s, t, reduced) : null);
  // The trees coming forward on the clip's clock (the step's own fx); fully there outside a clip
  setTreeHero(s ? treeHeroAt(s, t, reduced) : 1);
}
