import { type Story } from '../../core/stories';
import { type CardKind } from '../../core/series-cards';
import { type Lang } from '../../core/types';
import { modules } from '../../core/modules';
import { places, resolveTheme } from '../../core/config';

/** The relief recipe's three pictures for the cartouche, when it is asked and a layer of the clip has a recipe (light
 *  from the north-west at 45 degrees, the classic hillshade, not the hour's sun). */
export async function clipRecipe(story: Story, clip: Story, asked: CardKind[], lang: Lang): Promise<{ pics: CanvasImageSource[]; labels: string[] } | null> {
  const withRecipe = asked.includes('cartouche') ? [...clip.modules, ...clip.steps.flatMap((st) => st.modules ?? [])].map((id) => modules[id]).find((m) => m?.recipe) : undefined;
  const pics = withRecipe?.recipe && places[story.place] ? await import('../recipe-tile').then((r) => r.recipeCanvases(places[story.place], resolveTheme(story.theme), { azimuth: 315, altitude: 45 }, withRecipe.terrain ?? 1)) : null;
  return pics && withRecipe?.recipe ? { pics, labels: withRecipe.recipe.steps.map((st) => st[lang]) } : null;
}
