// One fixed colour per neighbourhood (or UAT), the same on the map and in every chart of the place, explained
// once. The colour comes from the unit's place in the place's own sorted list of ids, never from the subset on screen,
// so a unit keeps its colour when a chart shows five of them or all. Eight hues (the Okabe-Ito set, chosen for the
// three colour vision deficiencies), a shade for a dark card and one for a light card, each 4.5:1 on its card. With more
// than eight units the hues repeat, so a colour is never the only way to name a unit: the chart writes the name too,
// and `unitColourNote` says so. Pure.
import type { Lang } from './types';

export const UNIT_DARK = ['#ff9f3a', '#56b4e9', '#4fd1a5', '#f0e442', '#5b9cf0', '#ff7a9c', '#c9a0ff', '#d9d9d9'] as const;
export const UNIT_LIGHT = ['#a85a00', '#00659b', '#00755a', '#7a6a00', '#1d4ed8', '#b1224f', '#6b3fb5', '#4a4a4a'] as const;

/** The place's units in a stable order (by id, numeric-aware): the index is the unit's fixed slot. */
export const unitOrder = (ids: string[]): string[] => [...new Set(ids)].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

/** The colour of each unit of the place, by id. `all` is every unit of the place, not only the ones drawn. */
export function unitColours(all: string[], dark: boolean): Map<string, string> {
  const ramp = dark ? UNIT_DARK : UNIT_LIGHT;
  return new Map(unitOrder(all).map((id, i) => [id, ramp[i % ramp.length]]));
}

/** The one sentence under the first chart that uses the colours: what a colour means, and that it is not alone. */
export function unitColourNote(count: number, lang: Lang): string {
  const base = lang === 'ro' ? 'Fiecare cartier are aceeași culoare pe hartă și în grafice.' : 'Each neighbourhood keeps the same colour on the map and in the charts.';
  const rep = count > UNIT_DARK.length ? (lang === 'ro' ? ' Culorile se repetă peste opt cartiere, de aceea numele este scris mereu.' : ' With more than eight the colours repeat, so the name is always written.') : '';
  return base + rep;
}
