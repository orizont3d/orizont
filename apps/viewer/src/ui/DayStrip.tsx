// The band of the 30 days: a horizontal row of cards along the bottom of the map, one per day (thumbnail, number,
// title), the days not yet published dimmed with their date. One tab stop: the arrows, Home and End move along the
// band, Enter or a click opens the day; the story list beside it stays the full list (the same days, as text).
import { useEffect, useMemo, useRef, useState } from 'react';
import { dayCards, stripKey } from '../core/day-strip';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { thumbs } from './story-thumbs';
import { CloseButton } from './CloseButton';

import { catalogPair } from '../i18n';
interface Props {
  stories: Story[];
  place: string;
  placeNames: Record<string, string>;
  lang: Lang;
  active?: Story;
  onOpen: (s: Story) => void;
  onClose: () => void;
  /** The local date 'YYYY-MM-DD' (tests); today otherwise. */
  today?: string;
}

const T = catalogPair('dayStrip');

const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function DayStrip({ stories, place, placeNames, lang, active, onOpen, onClose, today }: Props) {
  const t = T[lang];
  const cards = useMemo(() => dayCards(stories, place, today ?? localDate()), [stories, place, today]);
  const start = Math.max(0, cards.findIndex((c) => c.story && c.story.id === active?.id));
  const [focus, setFocus] = useState(start);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const close = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) refs.current[focus]?.focus(); }, [focus]);
  return (
    <nav className="panel day-strip" aria-label={t.label}>
      <CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button day-strip-close" />
      <ol>
        {cards.map((c, i) => {
          const s = c.story;
          const when = `${c.day} ${t.month}`;
          const label = `${t.day} ${String(c.day).padStart(2, '0')}: ${s ? s.title[lang] : t.none}${s && s.place !== place ? ` (${placeNames[s.place] ?? s.place})` : ''}${c.published ? '' : `, ${t.soon} ${when}`}`;
          return (
            <li key={c.day} className={`${c.published ? '' : 'is-later'} ${s?.id === active?.id && s ? 'selected' : ''}`}>
              <button
                ref={(el) => { refs.current[i] = el; }}
                type="button"
                tabIndex={i === focus ? 0 : -1}
                aria-label={label}
                aria-current={s && s.id === active?.id ? 'true' : undefined}
                aria-disabled={s ? undefined : true}
                onClick={() => { setFocus(i); if (s) onOpen(s); }}
                onKeyDown={(e) => { const to = stripKey(e.key, i, cards.length); if (to !== null) { e.preventDefault(); moved.current = true; setFocus(to); } }}
              >
                {s && thumbs[s.id] ? <img src={thumbs[s.id]} alt="" width={96} height={58} loading="lazy" decoding="async" /> : <span className="day-strip-blank" aria-hidden="true" />}
                <b className="mono" aria-hidden="true">{String(c.day).padStart(2, '0')}</b>
                <span aria-hidden="true">{s ? s.title[lang] : t.none}</span>
                {!c.published && <small className="mono" aria-hidden="true">{when}</small>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
