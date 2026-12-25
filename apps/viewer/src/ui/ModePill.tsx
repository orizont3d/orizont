// The modes in one segmented pill: Explore / Drive / Walk / Story, the same button grammar as the light row (element
// 7). A tab list: one tab in the Tab order, the arrows move between them (Home / End to the ends), the current one
// selected; a mode the place does not offer is left out.
import { useRef, type KeyboardEvent } from 'react';
import type { Lang } from '../core/types';

import { text } from '../i18n';
export type Mode = 'explore' | 'drive' | 'walk' | 'story';
const LABEL: Record<Lang, Record<Mode, string>> = {
  ro: { explore: 'Explorează', drive: 'Condu', walk: 'Pe jos', story: 'Poveste' },
  en: { explore: 'Explore', drive: 'Drive', walk: 'Walk', story: 'Story' },
};

export function ModePill({ current, available, lang, onMode }: { current: Mode; available: Mode[]; lang: Lang; onMode: (m: Mode) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent, i: number) => {
    const n = available.length;
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onMode(available[to]);
    row.current?.querySelectorAll<HTMLButtonElement>('button')[to]?.focus();
  };
  return (
    <div ref={row} className="segmented mode-pill" role="tablist" aria-label={text(lang, 'map.mode')}>
      {available.map((m, i) => (
        <button key={m} type="button" role="tab" aria-selected={m === current} tabIndex={m === current ? 0 : -1} className={m === current ? 'is-active' : ''}
          onClick={() => onMode(m)} onKeyDown={(e) => move(e, i)}>{LABEL[lang][m]}</button>
      ))}
    </div>
  );
}
