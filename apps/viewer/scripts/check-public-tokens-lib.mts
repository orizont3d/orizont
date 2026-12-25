// An input that is not filled is never shipped. The gate reads every published story as the story page gets it (the
// app's own story route: storyToPage, pagePlace) and fills every text of every step the reader sees, in both
// languages, with the reader the page uses (fillNumbers, the place's real manifest): the card's texts, the panels'
// captions, the Video's key and the legend's labels and titles. A `{layer.key}` left in any of them fails. (the
// reader comes in as `fill`: the scripts' type check reads this file without the data package)

export interface TokenText { where: string; text: string }

/** Every string under `v`, with its path (`steps.3.x-key.items.0.label.en`). */
export function stringsOf(v: unknown, at = ''): TokenText[] {
  if (typeof v === 'string') return [{ where: at, text: v }];
  if (Array.isArray(v)) return v.flatMap((x, i) => stringsOf(x, at ? `${at}.${i}` : String(i)));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => stringsOf(x, at ? `${at}.${k}` : k));
  return [];
}

const TOKEN = /\{[\w-]+\.[\w-]+\}/;
/** The texts that still carry a `{layer.key}` once filled for `lang` by `fill` (the page's reader, fillNumbers with the
 *  place's manifest); the other language's keys skipped. */
export function unfilled(texts: TokenText[], fill: (text: string, lang: 'en' | 'ro') => string, lang: 'en' | 'ro'): TokenText[] {
  const other = lang === 'en' ? '.ro' : '.en';
  return texts.filter((t) => !t.where.endsWith(other) && TOKEN.test(t.text)).filter((t) => TOKEN.test(fill(t.text, lang)));
}
