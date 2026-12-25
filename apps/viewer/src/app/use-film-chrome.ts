// The page stripped down for a film or an embed: `?film=`, `?chrome=header`, `?embed=1`.
import { useEffect, useMemo, useState } from 'react';
import { EMBED_CLASS, parseEmbed } from '../core/embed';

/** The film modes: the story the one button plays, and its words. */
export const FILM_STORY: Record<string, string> = { neighbours: '07-in-jurul-clujului', ask: '10-intrebari-cluj' };
/** The search's placeholder, the question the film types into it. */
export const FILM_ASK = { en: 'Can you ask a map?', ro: 'Poți întreba o hartă?' } as const;
export const FILM_TEXT = { en: 'View neighbors', ro: 'Vezi vecinii' } as const;

/** The film mode of the link, the header-only page and the embed class on the page. */
export function useFilmChrome() {
  const [film, setFilm] = useState<string | null>(() => { const f = new URLSearchParams(window.location.search).get('film'); return f && FILM_STORY[f] ? f : null; });
  useEffect(() => { document.documentElement.classList.toggle('film-ask', film === 'ask'); return () => document.documentElement.classList.remove('film-ask'); }, [film]);
  // `?chrome=header`, the real header (with the real search) and the map, nothing else on the page.
  const chromeHeader = useMemo(() => new URLSearchParams(window.location.search).get('chrome') === 'header', []);
  // ?embed=1 for a site's iframe; the full-app-only controls are hidden by CSS under html.embed (core/embed.ts).
  useEffect(() => { if (!parseEmbed(window.location.search).on) return; document.documentElement.classList.add(EMBED_CLASS); return () => document.documentElement.classList.remove(EMBED_CLASS); }, []);
  useEffect(() => { document.documentElement.classList.toggle('chrome-header', chromeHeader); return () => document.documentElement.classList.remove('chrome-header'); }, [chromeHeader]);
  // The filmed field's width (`?filmfw=30`: 30 % of the frame's width), for a 16:9 film cut down to 4:5 and 9:16.
  useEffect(() => { const fw = Number(new URLSearchParams(window.location.search).get('filmfw')); if (film === 'ask' && fw > 0) document.documentElement.style.setProperty('--film-fw', `${fw}vw`); const tp = Number(new URLSearchParams(window.location.search).get('filmtop')); if (film === 'ask' && tp > 0) document.documentElement.style.setProperty('--film-top', `${tp}vh`); return () => { document.documentElement.style.removeProperty('--film-fw'); document.documentElement.style.removeProperty('--film-top'); }; }, [film]);
  return { film, setFilm, chromeHeader };
}
