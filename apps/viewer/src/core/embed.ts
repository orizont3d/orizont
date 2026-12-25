// `?embed=1` for a city hall's site: the map inside an iframe with the controls that only make sense in the
// full app (export, tuning, the play hint) hidden. The data credits and the attribution stay: a licence needs them, so
// embed mode never hides the attribution control. Default off; a normal link is unchanged.
export interface EmbedMode { on: boolean }

export function parseEmbed(search: string): EmbedMode {
  return { on: new URLSearchParams(search).get('embed') === '1' };
}

/** The class set on <html> in embed mode (index.css hides the full-app-only controls under it). */
export const EMBED_CLASS = 'embed';

/** The iframe a site owner pastes: always with a title (WCAG 4.1.2 / H64), lazy, no border, its own permissions off.
 *  The title and the address are escaped, so a place's name cannot break the markup. */
export function embedSnippet(url: string, title: string, width = 800, height = 600): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const u = new URL(url);
  u.searchParams.set('embed', '1');
  return `<iframe src="${esc(u.toString())}" title="${esc(title)}" width="${Math.round(width)}" height="${Math.round(height)}" loading="lazy" style="border:0" allow="fullscreen"></iframe>`;
}
