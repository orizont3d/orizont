// The mobile shell: the map fills the phone and the panels live in a sheet at the bottom with three
// tabs (story / layers / data) and three heights (peek, half, full). Drag the handle or tap it; tabs are buttons.
import { useRef, useState, type ReactNode } from 'react';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
export type SheetState = 'peek' | 'half' | 'full';
interface Tab { id: string; label: string; content: ReactNode }
interface Props { lang: Lang; tabs: Tab[]; initial?: string }

const ORDER: SheetState[] = ['peek', 'half', 'full'];
const T = catalogPair('bottomSheet');

export function BottomSheet({ lang, tabs, initial }: Props) {
  const [state, setState] = useState<SheetState>('peek');
  const [tab, setTab] = useState(initial ?? tabs[0]?.id);
  const startY = useRef<number | null>(null);
  const step = (dir: 1 | -1) => setState((s) => ORDER[Math.min(ORDER.length - 1, Math.max(0, ORDER.indexOf(s) + dir))]);
  const onPointerDown = (e: React.PointerEvent) => { startY.current = e.clientY; };
  const onPointerUp = (e: React.PointerEvent) => {
    if (startY.current === null) return;
    const dy = e.clientY - startY.current; startY.current = null;
    if (dy < -24) step(1); else if (dy > 24) step(-1); else setState((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'));
  };
  return (
    <section className={`sheet is-${state}`} aria-label={tabs.find((t) => t.id === tab)?.label}>
      <button type="button" className="sheet-handle" aria-label={T[lang].handle} onPointerDown={onPointerDown} onPointerUp={onPointerUp}
        onKeyDown={(e) => { if (e.key === 'ArrowUp') step(1); else if (e.key === 'ArrowDown') step(-1); }}>
        <span aria-hidden="true" />
      </button>
      <div className="sheet-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={t.id === tab ? 'is-active' : ''} onClick={() => { setTab(t.id); if (state === 'peek') setState('half'); }}>{t.label}</button>
        ))}
      </div>
      <div className="sheet-body" role="tabpanel">
        {tabs.find((t) => t.id === tab)?.content}
      </div>
    </section>
  );
}
