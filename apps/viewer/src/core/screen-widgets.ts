// The screen's instruments as layers (element 14): the compass, the scale bar, the legend on the map, the camera's
// numbers and the status labels, each on or off in the layer panel like a layer, so a capture can be made of a clean
// screen or of exactly the instruments it needs. Left alone, each follows its default (the theme's for the labels);
// once changed, the set shown is kept in the link (`ui=`), so a shared view keeps its instruments.
import type { Lang } from './types';

// `towns`, the places next door as chips at the frame's edge (ui/EdgeChips.tsx), a layer of its own in the simple
// interface (off by default, its data the place's `neighbours` source); the old layout does not list it.
export const WIDGETS = ['compass', 'scale', 'legend', 'camera', 'labels', 'weather', 'towns'] as const;
export type Widget = (typeof WIDGETS)[number];

export const WIDGET_LABEL: Record<Lang, Record<Widget, string>> = {
  ro: { compass: 'Busolă', scale: 'Scară', legend: 'Legenda pe hartă', camera: 'Cameră (cifrele)', labels: 'Etichetele de stare', weather: 'Vremea reală (Open-Meteo)', towns: 'Localitățile vecine' },
  en: { compass: 'Compass', scale: 'Scale bar', legend: 'Legend on the map', camera: 'Camera (the numbers)', labels: 'Status labels', weather: 'Real weather (Open-Meteo)', towns: 'Nearby towns' },
};

/** What is on when nothing was changed: the scale, the camera and the real weather always, the labels as the theme
 *  says. */
export function defaultWidgets(labels: boolean): Widget[] {
  return WIDGETS.filter((w) => w === 'scale' || w === 'camera' || w === 'weather' || (w === 'labels' && labels));
}

/** The set shown: the link's, if any, else the defaults. */
export function shownWidgets(chosen: Widget[] | undefined, labels: boolean): Widget[] {
  return chosen ?? defaultWidgets(labels);
}

export function toggleWidget(shown: Widget[], w: Widget, on: boolean): Widget[] {
  return WIDGETS.filter((x) => (x === w ? on : shown.includes(x)));
}

/** `ui=scale,legend` -> the set; `ui=none` -> a clean screen; anything unknown is dropped. */
export function parseWidgets(s: string | null): Widget[] | undefined {
  if (s === null) return undefined;
  if (s === 'none') return [];
  const list = s.split(',').filter((x): x is Widget => (WIDGETS as readonly string[]).includes(x));
  return list.length ? WIDGETS.filter((w) => list.includes(w)) : undefined;
}

export const formatWidgets = (w: Widget[]): string => (w.length ? w.join(',') : 'none');
