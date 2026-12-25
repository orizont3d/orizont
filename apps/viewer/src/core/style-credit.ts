// The credit a gallery style's license asks for ON the map that the tiles do not carry: OpenFreeMap's tiles carry
// "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" themselves; a theme whose design comes from someone else
// (Voyager: CARTO) lists the rest in `credit.onMap`. Pure: theme in, the attribution HTML out (MapLibre's
// attribution control takes HTML); the texts and links come from our own theme files, escaped all the same.
import type { Theme } from './types';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The extra attribution of a theme, as HTML links; '' when its license asks for nothing beyond the tiles' own credit. */
export function mapCreditHtml(theme: Pick<Theme, 'credit'>): string {
  return (theme.credit?.onMap ?? []).filter((c) => /^https:\/\//.test(c.url)).map((c) => `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.text)}</a>`).join(' ');
}
