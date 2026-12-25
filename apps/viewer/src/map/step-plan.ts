// Everything loads once; between steps only states change (hide / unhide, opacity, filter, camera, hour). What
// MapView does to the map when a step changes, as a pure plan, so the rule is testable on every story
// (map/step-reload.test.ts) instead of on one day.
//
// The keys are the dependencies of MapView's effects, one key per effect:
// - style: the basemap's style URL (a new one = setStyle, the whole style again)
// - modules: the module list, the theme id and the place (addModules: every `od:` layer removed and added, the Three
//   chain run again)
// - look: the theme's look (the same as modules, plus the effects `fx:halo-*`, `fx:hillshade`, ... removed and added)
// - rows: the illustrative rows of the street trees (a state: the Three chain run again, its layers kept)
import type { Theme } from '../core/types';
import type { RebuildMode } from './rebuild-mode';
import { FRAME_ONLY_FX } from '../core/frame-fx';

/** The theme's fx without a step's frame-only settings and states (see lookKeyOf). */
export const STATE_FX = ['timecode', 'chartBox', 'camFor', 'unire'];
export function layoutFx(fx: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!fx) return fx;
  const out: Record<string, unknown> = {};
  // A theme may name more keys that are states on its steps (fx.stateKeys: the dome, the sky, the seasons); they
  // reach the Three layers in place (MapView's stateKey effect), never a new look.
  const extra = Array.isArray(fx.stateKeys) ? (fx.stateKeys as string[]) : [];
  for (const [k, v] of Object.entries(fx)) if (!STATE_FX.includes(k) && !extra.includes(k)) out[k] = v;
  const st = out.streetTrees as Record<string, unknown> | undefined;
  if (st && 'rowsHidden' in st) { const { rowsHidden: _r, ...rest } = st; out.streetTrees = rest; }
  // The point cloud's run on the clip's clock (lift, recolor, boxes, their timing) is a state the layer reads each
  // frame (core/pixel-cloud.ts), never a new look
  const pc = out.pixelCloud as Record<string, unknown> | undefined;
  if (pc) { const { lift: _l, recolor: _c, boxes: _b, show: _w, square: _q, seconds: _s, delay: _d, ...rest } = pc; out.pixelCloud = rest; }
  return out;
}

/** A step's frame-only settings (the clock shown, the chart's box, the per-format cameras) and the illustrative rows
 *  shown or not are states, never a new look; a look change removes and adds the module layers again, so they stay out
 *  of this key. */
export const lookKeyOf = (theme: Theme) => JSON.stringify([theme.id, theme.street, theme.lights, layoutFx(theme.fx as Record<string, unknown> | undefined)]);
export const rowsKeyOf = (theme: Theme) => String(((theme.fx as { streetTrees?: { rowsHidden?: boolean } } | undefined)?.streetTrees)?.rowsHidden ?? '');

/** The step fx keys drawn only on the clip's frame, the overlay or the panels, never by the map's layers (no file of
 *  map/, three/ or modules/ reads them; `clipMap` has its own effect in MapView, the quiet map). In 'state' they are
 *  out of every key: a step changing only them does nothing to the map. */
export const FRAME_FX = [...STATE_FX, ...FRAME_ONLY_FX];

/** The fx keys read by the effects whose MapLibre layers keep the look they were added with (`fx:halo-*` glow,
 *  `fx:hillshade`, `fx:hypso`, `fx:story-*`, `fx:suburb`, `fx:subunit*`): a change of one of them removes and adds those
 *  `fx:` layers (never the `od:` ones). A superset on purpose: one more key only costs an `fx:` layer added again. */
export const FIXED_EFFECT_FX = ['glow', 'hillshade', 'chromaticHillshade', 'terrain', 'hypso', 'labels', 'story', 'pins', 'pulse', 'hud', 'innerGlow'];

/** The step fx without the frame-only keys and the street trees' rows (the 'state' fx key). */
export function stateFx(fx: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(layoutFx(fx) ?? {})) if (!FRAME_FX.includes(k)) out[k] = v;
  return out;
}
const fxRec = (t: Theme) => (t.fx as Record<string, unknown> | undefined) ?? {};
/** The fixed effects' inputs (see FIXED_EFFECT_FX), plus the theme's own list of effects. */
export const effectsKeyOf = (t: Theme) => JSON.stringify([t.effects ?? [], FIXED_EFFECT_FX.map((k) => fxRec(t)[k] ?? null)]);

/** A module layer as the plan sees it: what makes it a layer of its own (id, type, source); its paint, layout, filter and
 *  zoom range are values set in place (style-layers.ts restyleModules). */
interface LayerShape { id: string; type?: string; source?: unknown; 'source-layer'?: unknown }
interface ShapeModule { id: string; layers: (t: Theme, variant?: string) => readonly unknown[] }
/** The `od:` layers a theme draws for these modules (their ids, types and sources, in order): equal = the same layers,
 *  only other values (a state). */
export function odShapeOf(mods: readonly ShapeModule[], theme: Theme, variant: Record<string, string> = {}): string {
  return JSON.stringify(mods.map((mod) => mod.layers(theme, variant[mod.id]).map((l) => { const x = l as LayerShape; return [x.id, x.type, x.source ?? null, x['source-layer'] ?? null]; })));
}

export interface MapKeys { style: string; place: string; modules: string; look: string; rows: string; wide: string; fx: string; od: string; effects: string }

/** The keys of MapView's effects. `shown` is the theme as drawn (after the step's look and the generalization by zoom),
 *  `raw` the same before the generalization. 'state': the look is the theme itself (id, street, lights); the step's own
 *  fx is a key of its own (`fx`, without the frame-only keys), the generalization another (`wide`), both states of the
 *  kept layers while the `od:` layers drawn stay the same (`od`, from `odShape`, the caller's odShapeOf on `shown`). */
export function mapKeys(shown: Theme, moduleKey: string, placeId: string, raw: Theme = shown, mode: RebuildMode = 'legacy', odShape = ''): MapKeys {
  if (mode === 'legacy') return { style: shown.basemap?.style ?? '', place: '', modules: JSON.stringify([moduleKey, shown.id, placeId]), look: lookKeyOf(shown), rows: rowsKeyOf(shown), wide: '', fx: '', od: '', effects: '' };
  return {
    style: shown.basemap?.style ?? '', place: placeId, modules: moduleKey,
    look: JSON.stringify([raw.id, raw.street, raw.lights]), fx: JSON.stringify(stateFx(fxRec(raw))),
    rows: rowsKeyOf(shown), wide: JSON.stringify(stateFx(fxRec(shown))), od: odShape, effects: effectsKeyOf(raw),
  };
}

/** What MapView does to the map's layers: `modules` and `look` remove and add every `od:` layer and run the Three chain
 *  again (`look` also the effects whose look is fixed when added); in 'state': `mods` (a new module list, same place and
 *  theme) hides the layers of the modules that go, shows again or adds those of the ones that come (each layer added
 *  once, style-layers.ts reconcileModules); `fx` (a step's own fx) keeps the `od:` layers and sets their new values in
 *  place (a layer the fx draws in addition is added, one it no longer draws hidden), adds again only the fixed `fx:`
 *  effects whose inputs changed, and runs the Three chain (its layers set in place, added or taken away by their own
 *  setters); `wide` restyles the kept `od:` layers in place and runs the Three chain on them (the detail families come or
 *  go); `rows` runs the Three chain again on the kept layers. */
export type StepAction = 'modules' | 'look' | 'mods' | 'fx' | 'wide' | 'rows';
export const REBUILDS_OD: readonly StepAction[] = ['modules', 'look'];

/** The actions of one change of keys, in the order MapView runs them. 'legacy': one per changed key (each effect fired on
 *  its own). 'state': the one that covers the others (a look rebuild draws the new modules, the step's fx, the zoom's
 *  state and the rows too; a new place all of them; a new module list the step's fx, the zoom's state and the rows; the
 *  step's fx the zoom's state and the rows; the zoom's state the rows). */
export function planStep(prev: MapKeys | null, next: MapKeys, mode: RebuildMode = 'legacy'): StepAction[] {
  if (!prev) return ['modules'];
  const changed = (k: keyof MapKeys) => prev[k] !== next[k];
  if (mode === 'legacy') return (['modules', 'look', 'rows'] as const).filter(changed);
  const first = (['look', 'place', 'modules', 'fx', 'wide', 'rows'] as const).find(changed);
  return first === 'place' ? ['modules'] : first === 'modules' ? ['mods'] : first ? [first] : [];
}

/** The look the module layers are drawn with (the theme as drawn, its frame-only fx left out): what the style's load
 *  must have drawn for a step planned while the style was loading (map/step-run.ts). */
export const drawnKeyOf = (t: Theme) => JSON.stringify([t.id, t.street, t.lights, stateFx(fxRec(t))]);
