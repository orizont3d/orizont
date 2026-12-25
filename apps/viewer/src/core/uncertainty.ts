// Uncertainty as transparency: a layer is drawn less opaque the less certain its data is, and the legend says why.
// Certainty here is the source's level (A open, B non-commercial, C under an API's terms, D licence not confirmed)
// and whether the layer is a model (an estimate, N15), the weakest of them deciding. Off by default
// (fx.uncertainty.enabled): the default map is drawn as before.
import type { OdModule } from './module';
import type { Lang, Place } from './types';
import { moduleTiers, type Tier } from './profile';

/** `smoke`: the less certain layers also lose their edges, lines and dots blurred in proportion. */
export const UNCERTAINTY = { enabled: false, A: 1, B: 0.85, C: 0.85, D: 0.55, estimated: 0.6, smoke: true };
export type UncertaintyLook = typeof UNCERTAINTY;

/** How opaque a module is drawn (1 = as before) and what decided it: its weakest source's level, or 'estimated'. */
export function certaintyOf(mod: OdModule, place: Place, look: UncertaintyLook): { k: number; reason: Tier | 'estimated' | null } {
  if (!look.enabled) return { k: 1, reason: null };
  let k = 1, reason: Tier | 'estimated' | null = null;
  for (const t of moduleTiers(mod, place)) if (look[t] < k) { k = look[t]; reason = t; }
  if (mod.simulation && look.estimated < k) { k = look.estimated; reason = 'estimated'; }
  return { k, reason };
}

/** The opacity properties of each layer type that the transparency scales. */
export const OPACITY_PROPS: Record<string, string[]> = {
  fill: ['fill-opacity'], line: ['line-opacity'], circle: ['circle-opacity', 'circle-stroke-opacity'], symbol: ['text-opacity', 'icon-opacity'],
  'fill-extrusion': ['fill-extrusion-opacity'], raster: ['raster-opacity'], heatmap: ['heatmap-opacity'],
};

/** An opacity value scaled by k, as valid MapLibre style: a number times k, a zoom curve with its outputs scaled (a
 *  zoom expression must stay outermost), anything else wrapped in ['*', value, k]; absent = the default 1, so k. */
export function scaled(value: unknown, k: number): unknown {
  if (value === undefined) return k;
  if (typeof value === 'number') return value * k;
  const mul = (v: unknown) => (typeof v === 'number' ? v * k : ['*', v, k]);
  if (Array.isArray(value) && JSON.stringify(value[value[0] === 'interpolate' ? 2 : 1]) === '["zoom"]') {
    if (value[0] === 'interpolate') return value.map((v, i) => (i >= 4 && i % 2 === 0 ? mul(v) : v));
    if (value[0] === 'step') return value.map((v, i) => (i >= 2 && i % 2 === 0 ? mul(v) : v));
  }
  return ['*', value, k];
}

/** The blur that goes with a certainty k (1 = none): lines in pixels, dots as circle-blur (0-1). */
export function edgeSmoke(type: string, k: number): { prop: string; value: number } | null {
  if (k >= 1) return null;
  if (type === 'line') return { prop: 'line-blur', value: Math.round((1 - k) * 8 * 10) / 10 };
  if (type === 'circle') return { prop: 'circle-blur', value: Math.min(1, Math.round((1 - k) * 2 * 100) / 100) };
  return null;
}


// Cartography 5.10: a model says so on the frame. A clip step that shows a module declared as a model
// (`simulation`: an estimate, not a measurement) carries one small note in one wording, unless the step already says
// it in its own words: its frame note (`fx.frameNote`), its style label (`label`, "Modeled residents ...") or the sound
// legend (its title names the estimate) or its key (a title or a note with the word). Pure; drawn where the frame note stands (ui/clip-overlay/draw-clip-frame.ts).
export const MODEL_NOTE: Record<Lang, string> = { en: 'model, not a measurement', ro: 'model, nu măsurătoare' };

export interface NoteStep { modules?: string[]; fx?: unknown; label?: unknown; key?: { title?: Partial<Record<Lang, string>>; note?: Partial<Record<Lang, string>> } | null; chartDek?: Partial<Record<Lang, string>> | null; opacity?: Record<string, number> }
/** The words by which a step's own text counts as marking a model, an estimate or an illustration. */
export const MARK_WORDS = /model|estimat|ilustrativ|illustrative|scenari|schem|approximate|aproximativ/i;

/** What already marks the step as a model or an illustration, in its own words; null = nothing does. */
export function ownMarkOf(step: NoteStep): 'frameNote' | 'label' | 'soundLegend' | 'key' | 'chartDek' | null {
  const fx = (step.fx ?? {}) as Record<string, unknown>;
  const note = fx.frameNote as Record<string, unknown> | undefined;
  if (note && (typeof note.en === 'string' || typeof note.ro === 'string')) return 'frameNote';
  if (step.label) return 'label';
  if ((fx.soundLegend as { kind?: string } | undefined)?.kind) return 'soundLegend';
  if (step.chartDek && ['en', 'ro'].every((l) => MARK_WORDS.test(step.chartDek?.[l as Lang] ?? ''))) return 'chartDek';
  if (step.key && ['en', 'ro'].every((l) => MARK_WORDS.test(`${step.key!.title?.[l as Lang] ?? ''} ${step.key!.note?.[l as Lang] ?? ''}`))) return 'key';
  return null;
}

/** The note for the step in the clip's language: MODEL_NOTE when it shows a model and says nothing itself, else ''. */
export function modelNoteOf(step: NoteStep, storyModules: string[], isModel: (moduleId: string) => boolean, lang: Lang): string {
  if (ownMarkOf(step)) return '';
  // A step may say it already said it earlier (`modelNote: false` on the step; the story's estimate and illustrative
  // steps carry it)
  if ((step as { modelNote?: boolean }).modelNote === false) return '';
  // A module kept on the map at opacity 0 on this step shows nothing, so it says nothing either
  return (step.modules ?? storyModules).filter((id) => step.opacity?.[id] !== 0).some(isModel) ? MODEL_NOTE[lang] : '';
}
