// The credits of one frame of a clip: the source line names every dataset the frame shows, not only
// the story's main layer. A frame shows the basemap, the layers of its step (the story's, unless the step changes
// them), the terrain where an effect reads it (the contour lines, the ruler), the layer of its chart and the layers its
// figures come from. Every name is read from the place's credits, so the line follows the place; a dataset is named once.
import type { Lang, Place } from './types';
import type { Story, StoryStep } from './stories';

/** The basemap under every frame: the style is OpenFreeMap's, in the OpenMapTiles schema (its licence asks for the
 *  credit and the link to openmaptiles.org), drawn from OpenStreetMap. */
export const BASEMAP = ['openfreemap', 'openmaptiles', 'osm'];
/** The effects that read the terrain model (the step's `fx` keys). */
const TERRAIN_FX = ['contourLines', 'reliefRuler', 'hillshade'];
/** Manifest layers the place lists no source for, with what they are computed from. */
const COMPUTED: Record<string, (place: Place) => string[]> = { desert: (place) => [place.sources.transit?.credit ?? 'osm', 'ghsl-pop'] };

const layersIn = (text: string | undefined) => [...(text ?? '').matchAll(/\{([\w-]+)\.[\w-]+\}/g)].map((m) => m[1]);
const both = (t: Record<Lang, string> | string | undefined) => (typeof t === 'string' ? [t] : t ? [t.ro, t.en] : []);

/** The place's credit keys visible in `step`, basemap first. `moduleCredits` is a module's own `credits(place)`. */
export function frameCreditKeys(story: Story, step: StoryStep, place: Place, moduleCredits: (moduleId: string) => string[]): string[] {
  const keys: string[] = [];
  const add = (key?: string) => { if (key && place.credits[key] && !keys.includes(key)) keys.push(key); };
  BASEMAP.forEach(add);
  // A step that only leads into the valley (the same contour look as the next step: its terrain flat and its
  // hillshade at 0, core/contour-rise.ts) shows no terrain yet, so it does not credit it.
  const hidden = leadsIntoValley(story, step);
  for (const id of step.modules ?? story.modules) moduleCredits(id).filter((k) => !(hidden && k === place.sources.terrain?.credit)).forEach(add);
  const layers = new Set<string>();
  // A step's picture in the clip credits its own source (`image.key`).
  if (step.image?.key) add(step.image.key);
  if (step.chart) layers.add(step.chart.split('.')[0]);
  for (const t of [step.text, step.sub, ...(step.annotations ?? []).flatMap((a) => [a.label, a.value])]) for (const s of both(t)) layersIn(s).forEach((l) => layers.add(l));
  if (!hidden && step.fx && TERRAIN_FX.some((k) => k in step.fx!)) layers.add('terrain');
  // The layers read off the old sheet (fx.sheetLife's mass and marks; the drawn paper's shapes
  // from them, and today's roads and water as the pen draws them) credit the sheet's source.
  const fx = step.fx as { sheetLife?: { enabled?: boolean; mass?: string; marks?: string }; drawn?: { enabled?: boolean; buildingsFrom?: string; marksFrom?: string } } | undefined;
  if (fx?.sheetLife?.enabled) { layers.add(fx.sheetLife.mass ?? 'builtup-1955'); layers.add(fx.sheetLife.marks ?? 'marks-1955'); }
  if (fx?.drawn?.enabled) { if (fx.drawn.buildingsFrom) layers.add(fx.drawn.buildingsFrom); if (fx.drawn.marksFrom) layers.add(fx.drawn.marksFrom); }
  for (const layer of layers) (COMPUTED[layer]?.(place) ?? [place.sources[layer]?.credit]).forEach(add);
  // The real stars (fx.stars) are the HYG Database's, whose licence asks for the credit
  if ((step.fx as { stars?: { enabled?: boolean } } | undefined)?.stars?.enabled) add('hyg');
  return keys;
}

/** Whether `step` leads into the valley of the next: a rising contour look the same as the next step's. */
export function leadsIntoValley(story: Story, step: StoryStep): boolean {
  const look = (st?: StoryStep) => (st?.fx as { contourLines?: { rise?: number } } | undefined)?.contourLines;
  let i = story.steps.indexOf(step);
  if (i < 0) i = story.steps.findIndex((st) => st.title?.en === step.title?.en);
  const next = story.steps[i + 1];
  return i >= 0 && !!look(step)?.rise && !!next && JSON.stringify(look(step)) === JSON.stringify(look(next));
}

/** The source line for those keys: the one function (core/clip-credits.ts), each credit's on-screen form. */
export { creditLine } from './clip-credits';
