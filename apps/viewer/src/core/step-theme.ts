// The theme a story step is drawn with, as App computes it: the theme, the step's preset, the step's own fx with the
// tuned look over them (`raw`), then the generalization by the step camera's zoom (`shown`, core/generalize.ts).
// Pure, so the map's plan between steps is testable on the theme actually drawn (map/step-reload.test.ts).
import { themeAsShown } from './config';
import { deepMerge } from './fx';
import { generalizeTheme, type StoryGeneralize } from './generalize';
import { storyThreshold } from './story-generalize-flag';
import type { Theme } from './types';

export function stepThemes(themeId: string, preset: string | null | undefined, stepFx: Record<string, unknown> | undefined, tune: Partial<Theme>, zoom: number | null | undefined, story?: StoryGeneralize | null): { raw: Theme; shown: Theme } {
  const raw = themeAsShown(themeId, preset, stepFx ? deepMerge({ fx: stepFx } as Partial<Theme>, tune) : tune);
  return { raw, shown: generalizeTheme(raw, zoom, storyThreshold(story)) };   // the story's own threshold: ?f=prag-poveste only
}
