// The map's attribution line: each of the place's sources carries its credit, so the line names Overture, the
// city's own data and so on while a layer of that source is drawn (MapLibre shows a source's attribution only then).
import type { Place } from './types';

/** The credit of a source as HTML for the attribution control: a link when the credit has a URL, escaped text. */
export function attributionOf(place: Place, id: string): string | undefined {
  const c = place.sources[id]?.credit ? place.credits[place.sources[id].credit!] : undefined;
  if (!c) return undefined;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.text)}</a>` : esc(c.text);
}

