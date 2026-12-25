// The first-run tour (study sect. 5, texts EN + RO from it): four steps, a bubble by the real element (not a page over
// the map), Back / Next / Skip tour (the last says Done), Escape skips. Shown once by itself, a second after the map is
// up, on a plain visit (not over a story's Play, a clip's `ui=`, a photo); closing it is remembered (`od-tour-done`,
// try / catch; without storage, for this page). Started again from the "Start here" button and from Tools > Settings &
// help. The bubble is a non-modal dialog (role="dialog", aria-modal="false", named by its title); the focus goes to it
// and, at the end, back to "Start here". No movement under reduced motion (the stylesheet's fade is no-preference only).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { closePanel, getPanels, isOpen, markTourDone, onTourRequest, openPanel, subscribePanels, tourDone, tourMayAutostart } from '../core/ui-simple';
import { installSimpleUiCss } from './simple-ui-css';
import { PUBLIC } from '../core/public-build';
import { HOWTO_TEXT, howtoOn, tourMoreHref } from '../core/howto-flag';
import { placeBeside } from './tour-place';
import type { Lang } from '../core/types';

export interface TourStep { anchor: string[]; title: string; text: string; /** The step opens this panel (and the step after closes it again, if the step opened it). */ opens?: 'stories' }

export const TOUR: Record<Lang, { steps: TourStep[]; back: string; next: string; skip: string; done: string; start: string; of: (i: number, n: number) => string }> = {
  en: {
    steps: [
      { anchor: ['search'], title: 'Search or ask', text: 'Type a place, a street, or a question like \'schools within 10 minutes of the center\'. Ctrl K opens it from anywhere.' },
      { anchor: ['layers'], title: 'Open the layers', text: 'Trees, transport, noise, old maps: switch them on here. The legend shows up on the map when a layer is on.' },
      { anchor: ['stories'], title: 'Map stories', text: 'Want examples? Stories opens the map stories of the city. Press Play for a guided tour, Esc to stop and look around yourself.', opens: 'stories' },
      { anchor: ['share', 'data'], title: 'Share or add your data', text: 'Share copies a link to exactly this view. Under Data you can put your own file on the map. That\'s it, enjoy the city.' },
    ],
    back: 'Back', next: 'Next', skip: 'Skip tour', done: 'Done', start: 'Start here', of: (i, n) => `Step ${i} of ${n}`,
  },
  ro: {
    steps: [
      { anchor: ['search'], title: 'Caută sau întreabă', text: 'Scrie un loc, o stradă sau o întrebare ca „școli la 10 minute de centru”. Ctrl K deschide căutarea de oriunde.' },
      { anchor: ['layers'], title: 'Deschide straturile', text: 'Copaci, transport, zgomot, hărți vechi: le pornești de aici. Legenda apare pe hartă când un strat e pornit.' },
      { anchor: ['stories'], title: 'Povești pe hartă', text: 'Vrei exemple? Stories deschide poveștile de pe harta orașului. Apasă Play pentru un tur ghidat, iar Esc ca să te oprești și să explorezi singur.', opens: 'stories' },
      { anchor: ['share', 'data'], title: 'Distribuie sau adaugă datele tale', text: 'Share copiază linkul către exact această vedere. La Data îți poți pune propriul fișier pe hartă. Atât, spor la explorat.' },
    ],
    back: 'Înapoi', next: 'Mai departe', skip: 'Sari peste tur', done: 'Gata', start: 'Începe aici', of: (i, n) => `Pasul ${i} din ${n}`,
  },
};

/** The public build's tour: three steps, only on request ("Start here"), each on an element that is on the screen, and
 *  no word about what the build does not have (your own file, thirty maps). */
export const TOUR_PUBLIC: typeof TOUR = {
  en: {
    steps: [
      // The first step says only what answers on the globe, a place's name and the list
      { anchor: ['search'], title: 'Pick a place', text: 'Click a place\'s name on the globe, or pick it from the list. Ctrl K opens the search.' },
      { anchor: ['stories', 'places'], title: 'Play a story', text: 'Pick a place, then press Play on a story: the map moves through it step by step. Esc stops it, and you can look around yourself.' },
      { anchor: ['share'], title: 'Share it', text: 'Share sends a link to exactly this view. On the map, click any building to see what it is.' },
    ],
    back: TOUR.en.back, next: TOUR.en.next, skip: TOUR.en.skip, done: TOUR.en.done, start: TOUR.en.start, of: TOUR.en.of,
  },
  ro: {
    steps: [
      { anchor: ['search'], title: 'Alege un loc', text: 'Apasă pe numele unui loc de pe glob sau alege-l din listă. Ctrl K deschide căutarea.' },
      { anchor: ['stories', 'places'], title: 'Pornește o poveste', text: 'Alege un loc, apoi apasă Play la o poveste: harta o parcurge pas cu pas. Esc o oprește și poți explora singur.' },
      { anchor: ['share'], title: 'Trimite-o mai departe', text: 'Distribuie trimite un link către exact această vedere. Pe hartă, apasă pe orice clădire ca să vezi ce este.' },
    ],
    back: TOUR.ro.back, next: TOUR.ro.next, skip: TOUR.ro.skip, done: TOUR.ro.done, start: TOUR.ro.start, of: TOUR.ro.of,
  },
};
/** The tour a build shows. */
export const tourOf = (lang: Lang, isPublic: boolean = PUBLIC) => (isPublic ? TOUR_PUBLIC : TOUR)[lang];

/** The visible element a step points at (`[data-tour=...]`; the first one laid out, so the top strip on a wide
 *  screen and the bottom bar on a narrow one). Every name is looked at for a visible element before a hidden one is
 *  taken: on the home view the Stories tab is in the page but hidden, and the step stood on its empty box at the top
 *  left, over the home card; the card (`places`) is the step's element there. */
export function anchorOf(names: string[], doc: Document = document): HTMLElement | null {
  const all = names.map((n) => [...doc.querySelectorAll<HTMLElement>(`[data-tour="${n}"]`)]);
  for (const els of all) { const seen = els.find((el) => el.getClientRects().length > 0); if (seen) return seen; }
  for (const els of all) if (els[0]) return els[0];
  return null;
}

export function FirstRunTour({ lang, auto, delayMs = 1000, isPublic = PUBLIC, howto = howtoOn() }: { lang: Lang; /** May start by itself (a plain visit, not seen yet). */ auto: boolean; delayMs?: number; /** The public build's three steps (tests pass it). */ isPublic?: boolean; /** A "Learn more" link to the step's how-to page, only with `?f=howto`. */ howto?: boolean }) {
  const t = tourOf(lang, isPublic);
  const id = useId();
  const [step, setStep] = useState<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const openedStories = useRef(false);
  useEffect(() => { installSimpleUiCss(); }, []);
  const begin = useCallback(() => setStep(0), []);
  useEffect(() => onTourRequest(begin), [begin]);
  useEffect(() => {
    if (!auto || tourDone() || !tourMayAutostart(window.location.search)) return;
    const id = window.setTimeout(() => { if (!tourDone()) setStep(0); }, delayMs);
    return () => window.clearTimeout(id);
  }, [auto, delayMs]);
  const end = useCallback(() => {
    markTourDone();
    if (openedStories.current) { openedStories.current = false; closePanel('stories'); }
    setStep(null);
    // the button is away while the Stories list is open (below): the focus then goes to the Stories tab
    requestAnimationFrame(() => (start.current?.getClientRects().length ? start.current : document.querySelector<HTMLElement>('.hud-tabs [data-tour="stories"], .od-bottom-bar [data-tour="stories"]') ?? start.current)?.focus());
  }, []);
  // step 3 opens Stories (the one place the tour opens a panel) and the step after closes it again, if it opened it
  useEffect(() => {
    if (step === null) return;
    const opens = t.steps[step].opens === 'stories';
    if (opens && !isOpen(getPanels(), 'stories')) { openedStories.current = true; openPanel('stories', false); }
    if (!opens && openedStories.current) { openedStories.current = false; closePanel('stories'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  // the bubble beside its element, never over it (ui/tour-place.ts): the element stays seen and marked
  useLayoutEffect(() => {
    if (step === null) return;
    const place = () => {
      const el = anchorOf(t.steps[step].anchor);
      const vw = window.innerWidth, vh = window.innerHeight, w = Math.min(340, vw - 32), h = bubble.current?.offsetHeight || 180;
      if (!el) { setPos({ left: Math.max(16, (vw - w) / 2), top: Math.max(16, (vh - h) / 2) }); return; }
      el.classList.add('od-tour-target');
      const r = el.getBoundingClientRect();
      const at = placeBeside({ left: r.left, top: r.top, width: r.width, height: r.height }, { width: w, height: h }, { width: vw, height: vh });
      setPos({ left: at.left, top: at.top });
      return el;
    };
    const el = place();
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('resize', place); el?.classList.remove('od-tour-target'); };
  }, [step, t]);
  useEffect(() => { if (step !== null) bubble.current?.focus(); }, [step]);
  // "Start here" sat over the last story of the open list; it is at the bottom left only while the list is closed
  // (simple-ui-css.ts hides it on `data-list-open`); the tour stays in Tools > Settings & help
  const listOpen = isOpen(useSyncExternalStore(subscribePanels, getPanels, getPanels), 'stories');
  const n = t.steps.length;
  const s = step === null ? null : t.steps[step];
  const more = s ? tourMoreHref(s.anchor[0], howto) : null;
  return (
    <>
      <button ref={start} type="button" className="od-start" data-public={isPublic ? '1' : undefined} data-list-open={listOpen ? '1' : undefined} onClick={begin}>{t.start}</button>
      {s && step !== null && (
        <div ref={bubble} className="od-tour" role="dialog" aria-modal="false" aria-labelledby={`${id}-h`} aria-describedby={`${id}-p`} tabIndex={-1}
          style={pos ? { left: pos.left, top: pos.top } : { left: 16, top: 72 }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }}>
          <p className="od-tour-steps">{t.of(step + 1, n)}</p>
          <h2 id={`${id}-h`}>{s.title}</h2>
          <p id={`${id}-p`}>{s.text}</p>
          {more && <p className="od-tour-more"><a href={more}>{HOWTO_TEXT[lang].more}</a></p>}
          <div className="od-tour-buttons">
            {step > 0 && <button type="button" className="chip" onClick={() => setStep(step - 1)}>{t.back}</button>}
            {step < n - 1 && <button type="button" className="chip" onClick={() => setStep(step + 1)}>{t.next}</button>}
            <button type="button" className="chip" onClick={end}>{step < n - 1 ? t.skip : t.done}</button>
          </div>
        </div>
      )}
    </>
  );
}
