// The start screen of the public build: the title, ONE line that goes at the first click, the places as buttons (the
// list alternative of the globe: its two points are buttons too, CityLabels), and the place card (name, the stories
// recommended with "Play", "All N stories", a visible close; a bottom sheet on a phone, not modal: the globe stays
// alive). Every number is read from the stories passed in (the public catalog).
import './first-screen.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { productName, collectionName } from '../core/demo';
import { startCreditShort } from '../core/start-credit';
import { placeStories, recommendedStories, storyCountText } from '../core/start-stories';
import { POSSIBLE_NOTE, startCountText } from '../core/start-possible';
import { formatNumber } from '../i18n';
import { thumbs } from './story-thumbs';
import { SiteFooter } from './SiteFooter';
import { NearMe } from './NearMe';
import { LiveLayersSwitch, type LiveLayersEntry } from './LiveLayersSwitch';
import { useExclusive } from './use-exclusive';
import type { Story } from '../core/stories';
import type { Lang, Place } from '../core/types';
import { warmPlace } from '../core/place-warm';

export interface StartProps {
  stories: readonly Story[];
  /** The place whose card is open, or null. */
  card: string | null;
  onCard: (id: string | null) => void;
  onPlay: (s: Story) => void;
  /** "All N stories": the place, with the Stories panel open. */
  onAll: (id: string) => void;
  /** `possible`: the places a story could be made in, null while it loads or when it cannot be read (then only the
   *  stories are counted). `source`: where it is counted. */
  f2?: { possible: number | null; source: 'geonames' | 'places' };
  /** M4, only with `?f=loc`: "Pick a point" (latitude, longitude), under the places. */
  pickPoint?: ReactNode;
  /** The visitor's point opens as a click on the globe there (true when it did). */
  nearPoint?: (lat: number, lon: number) => boolean;
  /** The global view's switch ("Live layers"), under the places; absent in an export or an embed. */
  live?: LiveLayersEntry;
  /** The other language, at the end of the footer's row (it stays in "..." too). */
  onLang?: () => void;
}

const T = {
  en: { line: 'Pick a place to play its map stories', places: 'Places', play: 'Play', close: 'Close', cardOf: (n: string) => `Map stories in ${n}`, all: (n: number) => `All ${formatNumber('en', n)} stories`, none: 'No map stories here yet', sources: 'Sources', playName: (t: string) => `Play: ${t}`, back: 'Back to places', taller: 'Make the card taller', shorter: 'Make the card shorter' },
  ro: { line: 'Alege un loc ca să-i vezi poveștile', places: 'Locuri', play: 'Play', close: 'Închide', cardOf: (n: string) => `Poveștile de pe hartă: ${n}`, all: (n: number) => `Toate cele ${formatNumber('ro', n)} povești`, none: 'Încă nu sunt povești pe hartă aici', sources: 'Surse', playName: (t: string) => `Play: ${t}`, back: 'Înapoi la locuri', taller: 'Mărește cartela', shorter: 'Micșorează cartela' },
};

export function HomeStart({ lang, places, start }: { lang: Lang; places: Place[]; start: StartProps }) {
  const t = T[lang];
  const { stories, card, onCard, onPlay, onAll, f2, pickPoint, nearPoint, live, onLang } = start;
  const [line, setLine] = useState(true);
  const opener = useRef<HTMLElement | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  // The phone's handle drags or taps the card taller or shorter, as Play's does. (kept per card: another card, or the
  // same one opened again, starts at its compact height)
  const [tallFor, setTallFor] = useState<string | null>(null);
  const tall = !!card && tallFor === card;
  const setTall = (v: boolean | ((was: boolean) => boolean)) => setTallFor((typeof v === 'function' ? v(tall) : v) ? card : null);
  const dragFrom = useRef<number | null>(null);
  const dragged = useRef(false);
  // the one line goes at the first click (a tap, or Enter on a button, is a click)
  useEffect(() => {
    if (!line) return;
    const off = () => setLine(false);
    document.addEventListener('click', off, { capture: true, once: true });
    return () => document.removeEventListener('click', off, { capture: true });
  }, [line]);
  // the card takes the focus when it opens; on close the focus goes back to what opened it
  useEffect(() => { if (card) head.current?.focus(); }, [card]);
  const place = card ? places.find((p) => p.id === card) : undefined;
  const close = () => { onCard(null); const el = opener.current; opener.current = null; if (el?.isConnected) requestAnimationFrame(() => el.focus()); };
  // The card and the account's panels share the side of the screen: one closes the other.
  useExclusive('end', 'start-card', !!place, () => onCard(null));
  const recommended = place ? recommendedStories(stories, place.id) : [];
  const total = place ? placeStories(stories, place.id).length : 0;
  return (
    <>
      <section className={`panel home home-start${place ? ' has-card' : ''}`} aria-labelledby="home-title" data-tour="places">
        <h1 id="home-title">{productName(lang)}</h1>
        {collectionName() && <p className="small muted home-collection">{collectionName()}</p>}
        {line && <p className="lead home-line">{t.line}</p>}
        {f2 && <p className="home-count" role="status" aria-live="polite">{startCountText(places.reduce((n, p) => n + placeStories(stories, p.id).length, 0), f2.possible, lang)}</p>}
        {f2 && f2.possible !== null && <p className="small muted home-count-note">{POSSIBLE_NOTE[f2.source][lang]}</p>}
        <ul className="home-places" aria-label={t.places}>
          {places.map((p) => {
            const n = placeStories(stories, p.id).length;
            // The place as a card with the picture of its first recommended story
            const cover = thumbs[recommendedStories(stories, p.id, 1)[0]?.id ?? ''];
            return (
              <li key={p.id}>
                <button type="button" className={`home-place${cover ? ' has-cover' : ''}`} aria-expanded={card === p.id} onPointerEnter={() => warmPlace(p.id)} onFocus={() => warmPlace(p.id)} onClick={(e) => { opener.current = e.currentTarget; onCard(p.id); }}>
                  {cover && <img className="home-place-cover" src={cover} alt="" width={320} height={180} loading="lazy" />}
                  <span className="dot" aria-hidden="true" />
                  <span className="name">{p.name[lang]}<small className="mono">{storyCountText(n, lang)}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
        <NearMe lang={lang} places={places} onPlace={(id, from) => { opener.current = from; onCard(id); }} onPoint={nearPoint} />
        {pickPoint}
        {live && <LiveLayersSwitch lang={lang} {...live} />}
        {/* The globe's credit in one line, its sources on the about page (the full credit stays in the globe's corner). */}
        <p className="small muted credit home-credit">{startCreditShort(lang)} <a href={`about.html${lang === 'ro' ? '?lang=ro' : ''}#credits`}>{t.sources}</a></p>
        <SiteFooter lang={lang} onLang={onLang} />
      </section>
      {place && (
        <section className={`start-card panel${tall ? ' is-tall' : ''}`} role="region" aria-labelledby="start-card-h" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
          {/* The handle is a control (shown on a phone only, first-screen.css): a tap or a drag makes the card taller or shorter; dragging down from the compact height closes the card, as its cross does. */}
          <button type="button" className="start-card-grip" aria-label={tall ? t.shorter : t.taller} aria-expanded={tall}
            onPointerDown={(e) => { dragFrom.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture?.(e.pointerId); }}
            onPointerUp={(e) => { const from = dragFrom.current; dragFrom.current = null; if (from === null) return; const dy = from - e.clientY; if (Math.abs(dy) <= 30) return; dragged.current = true; if (dy > 0) setTall(true); else if (tall) setTall(false); else close(); }}
            onClick={() => { if (dragged.current) { dragged.current = false; return; } setTall((v) => !v); }}><span aria-hidden="true" /></button>
          {/* On a wide screen the card takes the places' panel on the left (no window floating over the map), so its way out is "Back to places" (first-screen.css shows it from 1200 px, the close cross below that). */}
          <button type="button" className="text-button start-card-back" onClick={close}><ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> {t.back}</button>
          <div className="start-card-head">
            <h2 id="start-card-h" ref={head} tabIndex={-1}>{place.name[lang]}</h2>
            <button type="button" className="start-card-close" aria-label={t.close} onClick={close}><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
          </div>
          <p className="small muted">{total > 0 ? storyCountText(total, lang) : t.none}</p>
          {recommended.length === 0 ? <p>{t.none}</p> : (
            <ul className="start-stories is-lead">
              {recommended.map((s, i) => {
                const title = s.title[lang] ?? s.title.en;
                // The first story leads, its picture 16:9 over the card's width, a large Play
                if (i === 0) return (
                  <li key={s.id} className="start-lead">
                    {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" width={320} height={180} loading="lazy" /> : <span className="start-thumb" aria-hidden="true" />}
                    <span className="start-story-text"><strong>{title}</strong><span className="small muted">{s.objective?.[lang] ?? ''}</span></span>
                    <button type="button" className="primary-action start-play" aria-label={t.playName(title)} onClick={() => onPlay(s)}>{t.play}</button>
                  </li>
                );
                return (
                  <li key={s.id}>
                    {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" width={64} height={40} loading="lazy" /> : <span className="start-thumb" aria-hidden="true" />}
                    <span className="start-story-text"><strong>{title}</strong><span className="small muted">{s.objective?.[lang] ?? ''}</span></span>
                    <button type="button" className="primary-action start-play" aria-label={t.playName(title)} onClick={() => onPlay(s)}>{t.play}</button>
                  </li>
                );
              })}
            </ul>
          )}
          {total > recommended.length && <button type="button" className="text-button start-all" onClick={() => onAll(place.id)}>{t.all(total)}</button>}
        </section>
      )}
    </>
  );
}
