// The clip's source line by the moment: it names every dataset the frame
// shows at that moment, read from the place's credits (never typed). A frame shows its step's layers (the story's,
// unless the step changes them), the basemap drawn from OpenStreetMap, the satellite-estimated crowns only once they
// have come in (core/tree-order.ts crownsAlpha, as the map draws them), and its chart's own source while the chart is
// on (a series counted elsewhere names its credit: the trees' `mapped_by_year`, ohsome). The ending's card shows the
// globe's imagery (credited above its ring, core/start-credit.ts) over the map it flew out of: its line names
// OpenStreetMap's contributors. Pure: the place and the modules' credits are handed in.
import { fxDefaults } from './fx';
import { crownsAlpha, type CrownsLook } from './tree-light';
import type { Story, StoryStep } from './stories';
import type { Credit, Lang, Place } from './types';
import { stepAt } from './video-timeline';
import { GLOBFP_CREDIT } from './globfp-flag';

/** The basemap under every frame of a map: drawn from OpenStreetMap. */
const BASEMAP = 'osm';

let treeDefaults: CrownsLook | null = null;
/** The step's tree order as the map applies it: the defaults with the step's own values over them. */
export function stepTreeOrder(step: StoryStep): CrownsLook {
  treeDefaults ??= fxDefaults().treeOrder;
  return { ...treeDefaults, ...((step.fx as { treeOrder?: Partial<CrownsLook> } | undefined)?.treeOrder ?? {}) };
}

/** Whether the satellite-estimated crowns show `s` seconds into `step` (any of their light at all). */
export const crownsShow = (step: StoryStep, s: number) => crownsAlpha(stepTreeOrder(step), s) > 0;

/** The credit keys of the frame `time` seconds into `clip` (its steps, a cut's included), module datasets first, the
 *  basemap after them, each once. `chartOn`: the step's chart is on screen. */
export function creditKeysAt(story: Pick<Story, 'modules'>, clip: Story, time: number, place: Place, moduleCredits: (moduleId: string) => string[], chartOn: boolean): string[] {
  const { i, start } = stepAt(clip, time);
  const step = clip.steps[i];
  if (!step) return [];
  // A step whose frame shows none of its modules' data names its own sources only
  const only = (step as { creditsOnly?: string[] }).creditsOnly;
  if (only) return only.filter((k) => !!place.credits[k] && k !== GLOBFP_CREDIT);
  const keys: string[] = [];
  const add = (key?: string) => { if (key && key !== GLOBFP_CREDIT && place.credits[key] && !keys.includes(key)) keys.push(key); };
  const crowns = place.sources['trees-canopy']?.credit;
  const hidden = crowns && !crownsShow(step, time - start) ? crowns : undefined;
  for (const id of step.modules ?? story.modules) for (const k of moduleCredits(id)) if (k !== hidden) add(k);
  if (chartOn && step.chart) {
    const [layer, id] = step.chart.split('.');
    const src = place.sources[layer];
    add(src?.seriesCredit?.[id] ?? src?.credit);
    // Once the race has turned into the comparison, its sources too (population, height, stops).
    if (step.chartMorph && time - start >= step.chartMorph.at) for (const k of step.chartMorph.credits ?? []) add(k);
  }
  // The datasets a step's effects draw, named by the step (the ring's units, the census, the roads, the buildings).
  for (const k of step.credits ?? []) add(k);
  // The real stars are the HYG Database's (CC BY-SA 2.5 asks for the credit), as core/frame-credits.ts
  if ((step.fx as { stars?: { enabled?: boolean } } | undefined)?.stars?.enabled) add('hyg');
  add(BASEMAP);
  return keys;
}

/** A credit's on-screen form in `lang`: its `short` (one for both languages, or {ro, en}), else its full text. */
export const shortOf = (c: Credit | undefined, lang: Lang = 'en') => (c ? (typeof c.short === 'string' ? c.short : c.short?.[lang]) ?? c.text : undefined);

/** A credit's compact form in `lang` (its `compact`, one for both languages or {ro, en}), the least its licence asks
 *  for on a frame, checked at the source; none where it was not checked. */
export const compactOf = (c: Credit | undefined, lang: Lang = 'en') => (c ? (typeof c.compact === 'string' ? c.compact : c.compact?.[lang]) : undefined);

export const MAP_CREDIT: Record<Lang, string> = { en: 'Map: MapTheClouds', ro: 'Hartă: MapTheClouds' };
/** `line` (the data attributions, may be empty) with the map credit last, "; " between. */
export const withMapCredit = (line: string | null | undefined, lang: Lang = 'en') => (line ? `${line}; ${MAP_CREDIT[lang]}` : MAP_CREDIT[lang]);
export const MAP_CREDIT_ON_VIDEO = false;

/** The line for those keys: each credit's on-screen form in `lang` (shortOf), each once, "; " between. The one source
 *  line of the clip, the end card and the step's line (core/frame-credits.ts). */
export function creditLine(keys: string[], place: Place, lang: Lang = 'en'): string | null {
  const names = keys.map((k) => shortOf(place.credits[k], lang)).filter((t): t is string => !!t);
  return names.length ? [...new Set(names)].join('; ') : null;
}

/** The day's credit keys: every dataset any frame of `clip` shows (each step at its start and its end, its chart on),
 *  module datasets first, the basemap last, each once. */
export function dayCreditKeys(story: Pick<Story, 'modules'>, clip: Story, place: Place, moduleCredits: (moduleId: string) => string[]): string[] {
  const keys: string[] = [];
  let at = 0;
  for (const st of clip.steps) {
    for (const t of [at, at + st.duration - 0.001]) for (const k of creditKeysAt(story, clip, t, place, moduleCredits, !!st.chart)) if (k !== BASEMAP && !keys.includes(k)) keys.push(k);
    at += st.duration;
  }
  if (place.credits[BASEMAP]) keys.push(BASEMAP);
  return keys;
}

/** The ending's line: the day's sources, from the story's credits (dayCreditKeys), not the map
 *  alone; the globe's imagery stands above its ring. Without the keys, the map it flew out of. */
export const endCreditLine = (place: Place | undefined, keys?: string[], lang: Lang = 'en') => (place ? creditLine(keys?.length ? keys : [BASEMAP], place, lang) : null);
