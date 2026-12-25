// The legend as a card (element 1): the layer's title, one line with where its data comes from ("Provider, Provider,
// year", the year the data was read), the unit, then the ramp with its ticks or the swatches. The source is text, not
// a picture, so it reads, copies and prints. The same card in the inspector and on the map.
import type { Credit } from './types';

/** "OpenStreetMap, GHSL, 2026": each source once, in order, then the year the data was read (none if unknown). */
export function legendSource(credits: (Credit | undefined)[], extracted?: string | null): string {
  const names = [...new Set(credits.filter((c): c is Credit => !!c).map((c) => c.text))];
  const year = extracted && /^\d{4}/.test(extracted) ? extracted.slice(0, 4) : '';
  return [...names, year].filter(Boolean).join(', ');
}

/** Where each tick sits on the ramp, as a share of its width: evenly from 0 to 1. */
export function tickStops(n: number): number[] {
  return n <= 1 ? [0] : Array.from({ length: n }, (_, i) => i / (n - 1));
}
