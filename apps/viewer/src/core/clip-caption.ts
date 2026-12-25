// What carries a step's words in the clip: the step's own card (the default), the old burned subtitle (`card=subtitle`,
// kept for one more release) or nothing (`caption=none`, the clean variant for YouTube; the .srt / .vtt files stay).
// Read from the link by the lazy export and Play preview, never by the entry.
export type Caption = 'card' | 'subtitle' | 'none';

export function captionOf(search: string): Caption {
  const q = new URLSearchParams(search);
  const c = q.get('caption');
  if (c === 'card' || c === 'subtitle' || c === 'none') return c;
  return (q.get('card') ?? '').split(',').includes('subtitle') ? 'subtitle' : 'card';
}

/** The caption the page's own link asks for (the card where there is no page: tests, server rendering). */
export const captionNow = (): Caption => captionOf(typeof window === 'undefined' || !window.location ? '' : window.location.search);
