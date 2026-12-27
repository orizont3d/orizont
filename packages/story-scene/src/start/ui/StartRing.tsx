// Published days carry their thumbnail, the future only its number and theme. Every box is a button ("Ziua N: <tema>")
// that opens the day; one tab stop, the arrows move along the ring and turn it to the focused day. The days are also a
// list (the stories panel and ?view=list). Loaded lazily.
import './start-ring.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DAYS, LATE_THEMES, SERIES_TITLE, campaignDay, turnTo } from '../core/end-card';
import { dayCards, stripKey } from '@orizont3d/viewer/core/day-strip';
import { layoutRing } from '../core/start-ring-layout';
import type { Story } from '@orizont3d/viewer/core/stories';
import type { Lang } from '@orizont3d/viewer/core/types';
import { isBelow, media } from '@orizont3d/viewer/core/breakpoints';
import { thumbs } from '@orizont3d/viewer/ui/story-thumbs';

import { catalogPair } from '@orizont3d/viewer/i18n';
interface Props {
  stories: Story[];
  lang: Lang;
  reducedMotion: boolean;
  onOpen: (s: Story) => void;
  onList: () => void;
  /** The local date 'YYYY-MM-DD' (tests); today otherwise. */
  today?: string;
  /** The panel folded: the ring re-centres on the whole window. */
  bare?: boolean;
}

const T = catalogPair('startRing');


/** A phone (the ring flattens under the globe); false where there is no window (tests). */
function usePhone(): boolean {
  const q = media('--compact');
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

/** How far the start panel reaches into the ring's box, as the start globe measures it (none on a phone or tablet,
 *  where the panel is a sheet at the bottom). */
export function panelEdge(el: HTMLElement): number {
  const panel = document.querySelector<HTMLElement>('.home');
  if (!panel || isBelow(window.innerWidth, 'large') || getComputedStyle(panel).display === 'none') return 0;
  return Math.max(0, Math.round(panel.getBoundingClientRect().right - el.getBoundingClientRect().left));
}

const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function StartRing({ stories, lang, onOpen, onList, today, bare = false }: Props) {
  const t = T[lang];
  const narrow = usePhone();
  const date = today ?? localDate();
  const centre = campaignDay(date);
  // The place does not matter on the globe: the first place's story of each day.
  const cards = useMemo(() => dayCards(stories.filter((s) => s.day > 0), '', date), [stories, date]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, left: 0 });
  const [turn, setTurn] = useState(0);
  const [focus, setFocus] = useState(centre - 1);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const moved = useRef(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight, left: panelEdge(el) });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [bare]);
  // the ring no longer turns on its own, only the globe does; it moves when the arrows bring a
  // day to the front or a card is clicked.
  useEffect(() => { if (moved.current) refs.current[focus]?.focus(); }, [focus]);
  // A phone's ring is flatter and sits lower, under the globe, so it never covers the places' markers.
  // Centred where the globe is: in the space the panel leaves (home-globe.ts composeGlobe), not on the whole window.
  // The cards on their ellipse, sized by depth and never covering each other (core/start-ring-layout.ts).
  const at = new Map(layoutRing(centre, turn, size.w, size.h, size.left, narrow).map((b) => [b.day, b]));
  return (
    <div ref={box} className="start-ring">
      <p className="start-ring-title mono" style={{ left: size.left + (size.w - size.left) / 2 }}>{SERIES_TITLE}</p>
      <nav aria-label={t.label}>
        <ol>
          {cards.map((c, i) => {
            const b = at.get(c.day);
            const s = c.story;
            const theme = s?.challenge ?? LATE_THEMES[c.day] ?? '';
            const shown = c.published && !!s;
            // The name starts with the card's visible text (the number, then the theme), the rest for screen readers
            // only (axe label-content-name-mismatch): "click 13" by voice finds the card.
            const more = `, ${t.day} ${c.day}${shown ? '' : `, ${t.soon} ${c.day} ${t.month}`}`;
            const w = b?.w ?? 0, h = b?.h ?? 0;
            return (
              <li key={c.day} style={b ? { left: b.x - w / 2, top: b.y - h / 2, width: w, height: h, zIndex: b.z, opacity: 0.75 + 0.25 * ((b.depth + 1) / 2), '--s': b.scale } as React.CSSProperties : { display: 'none' }}
                className={`${shown ? 'is-past' : 'is-later'}${c.day === centre ? ' is-today' : ''}${b && b.scale < 0.72 ? ' is-small' : ''}`}>
                <button ref={(el) => { refs.current[i] = el; }} type="button" tabIndex={i === focus ? 0 : -1}
                  aria-current={c.day === centre ? 'date' : undefined} aria-disabled={s ? undefined : true}
                  onClick={() => { setFocus(i); setTurn(turnTo(c.day, centre)); if (s) onOpen(s); }}
                  onKeyDown={(e) => {
                    const to = stripKey(e.key, i, DAYS);
                    if (to === null) return;
                    e.preventDefault(); moved.current = true; setFocus(to); setTurn(turnTo(to + 1, centre));
                  }}>
                  {shown && thumbs[s.id] && <img src={thumbs[s.id]} alt="" />}
                  <b className="mono">{c.day}</b>{' '}
                  <span className={shown && thumbs[s.id] ? 'visually-hidden' : 'start-ring-theme'}>{theme || t.none}</span>
                  <span className="visually-hidden">{more}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <button type="button" className="chip start-ring-list" onClick={onList}>{t.list}</button>
    </div>
  );
}
