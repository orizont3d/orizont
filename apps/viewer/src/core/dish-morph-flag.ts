export type DishLayoutId = 'bowl' | 'layered' | 'tray';
export type DishGroupKey = 'kind' | 'cuisine';
export type DishPalette = 'unit' | 'taste';

export interface DishMorphLook {
  enabled: boolean;
  /** `bowl`: concentric rings; `layered`: stacked bands inside the round dish; `tray`: a baking tray seen in section,
   *  the groups as horizontal layers, the largest at the bottom, each layer's height its share. */
  layout: DishLayoutId;
  /** The tag the places are grouped by. */
  groupKey: DishGroupKey;
  /** A group with fewer places joins "other". */
  minGroup: number;
  /** At most this many named groups (the palette keeps four hues and a gray apart for every color vision). */
  maxNamed: number;
  /** true: the three beats run on the step's seconds; false: `progress` (0 map .. 1 dish) is shown as it is. */
  auto: boolean;
  progress: number;
  /** Seconds into the step: when the travel starts, how long it takes, how long the dish holds, the way back. */
  startAt: number;
  travel: number;
  hold: number;
  back: number;
  /** 0..0.9: how much of the travel is spent on the particles leaving one after another (0 = all at once). */
  stagger: number;
  /** The plate's outer radius, as a fraction of the frame's shorter side, and its center, as fractions of the frame. */
  radius: number;
  cx: number;
  cy: number;
  /** A particle's radius on the map, px. */
  mapDot: number;
  /** The lines between the ingredients (ink, faint). */
  dividers: boolean;
  /** 0..1: how much the plate covers the map under it (the theme's ground color), so the dish reads on a busy map. */
  plateFill: number;
  palette: DishPalette;
  /** The step starts with the dish already whole (the steps after the morph's own: the history over the full tray, the
   *  way back): it holds `hold` s from the step's first frame, then travels back over `back` s. */
  whole: boolean;
  /** In a wide frame (16:9) the dish slides to this center x (a share of the frame) over `slideS` s, to leave room
   *  for a card beside it; -1 = it stays at `cx`. Tall frames never slide. */
  slideTo: number;
  slideS: number;
  /** The direct labels on the tray's layers (the manifest's shares), in place of a legend. */
  labels: boolean;
  /** The labels' opacity (the history over the tray: 0.6, so the card beside it leads). */
  labelsAlpha: number;
}
export const DISH_MORPH: DishMorphLook = {
  enabled: false, layout: 'bowl', groupKey: 'kind', minGroup: 20, maxNamed: 4, auto: true, progress: 0,
  startAt: 3, travel: 3, hold: 2, back: 2.5, stagger: 0.45, radius: 0.36, cx: 0.5, cy: 0.5, mapDot: 3, dividers: false, plateFill: 0.88, palette: 'unit', whole: false, slideTo: -1, slideS: 0.6, labels: false, labelsAlpha: 1,
};

/** The prototype's flag (`?f=zi23-fel`). No longer a gate, the morph is the day's hero and a step alone turns it on
 *  (fx.dishMorph.enabled); kept so an old link still parses. */
export const DISH_FLAG = 'zi23-fel';
export function dishFlagged(search: string | null | undefined): boolean {
  return new URLSearchParams(search ?? '').getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(DISH_FLAG);
}
const first = typeof location !== 'undefined' ? dishFlagged(location.search) : false;
/** Did the visit open with the flag? */
export const dishFlagOn = () => first;
