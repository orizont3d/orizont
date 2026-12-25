// ONE sheet at the bottom with its tabs inside it, Stories, Layers and Data, and three heights: only the tabs (the map
// almost whole), half, nearly full. The tabs are the APG tabs pattern (one Tab stop, the arrows, Home and End move
// between them, each controls its panel); the handle is a button: a tap goes one height up (from the top back to the
// tabs only), a drag up or down goes one height that way, the arrow keys up and down too. Escape inside the sheet
// lowers it to the tabs and puts the focus on the current tab. The open tab is the panels' shared state
// (core/ui-simple.ts), so "All N stories", the link's `open=` and the first place line work as they do with the bottom
// bar.
import './tab-sheet.css';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CLOSED, setPanels, type OpenPanels, type PanelTab } from '../core/ui-simple';
import type { Lang } from '../core/types';

const T = {
  en: { sheet: 'Panels', handle: (h: string) => `Sheet height: ${h}. Change it`, heights: { peek: 'tabs only', half: 'half', full: 'full' } },
  ro: { sheet: 'Panouri', handle: (h: string) => `Înălțimea foii: ${h}. Schimb-o`, heights: { peek: 'doar filele', half: 'jumătate', full: 'întreagă' } },
};
type Height = 'peek' | 'half' | 'full';

interface Props {
  lang: Lang;
  open: OpenPanels;
  tabs: { id: PanelTab; label: string; icon: ReactNode; content: ReactNode }[];
  tall: boolean;
  setTall: (v: boolean) => void;
}

export function TabSheet({ lang, open, tabs, tall, setTall }: Props) {
  const t = T[lang];
  const shown = (open.right ?? open.left) as PanelTab | null;
  const [last, setLast] = useState<PanelTab>(tabs[0].id);
  const active = shown && tabs.some((x) => x.id === shown) ? shown : last;
  const height: Height = !shown ? 'peek' : tall ? 'full' : 'half';
  const tabRefs = useRef(new Map<PanelTab, HTMLButtonElement>());
  const dragFrom = useRef<number | null>(null);
  const dragged = useRef(false);
  const show = (id: PanelTab) => { setLast(id); setPanels({ left: id === 'stories' ? id : null, right: id === 'stories' ? null : id }); };
  const to = (h: Height) => { if (h === 'peek') { setTall(false); setPanels(CLOSED); return; } setTall(h === 'full'); if (!shown) show(active); };
  const order: Height[] = ['peek', 'half', 'full'];
  const step = (dir: 1 | -1) => to(order[Math.min(2, Math.max(0, order.indexOf(height) + dir))]);
  const focusTab = (id: PanelTab) => requestAnimationFrame(() => tabRefs.current.get(id)?.focus());
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = tabs.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    show(tabs[j].id);
    focusTab(tabs[j].id);
  };
  const onSheetKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || e.defaultPrevented || height === 'peek') return;
    e.preventDefault();
    to('peek');
    focusTab(active);
  };
  const tabId = (id: PanelTab) => `tab-sheet-tab-${id}`;
  const panelId = (id: PanelTab) => `tab-sheet-panel-${id}`;
  return (
    <section className={`sheet tab-sheet is-${height}`} aria-label={t.sheet} onKeyDown={onSheetKey}>
      <button type="button" className="tab-sheet-handle" aria-label={t.handle(t.heights[height])}
        onPointerDown={(e) => { dragFrom.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture?.(e.pointerId); }}
        onPointerUp={(e) => { const from = dragFrom.current; dragFrom.current = null; if (from === null) return; const dy = from - e.clientY; if (Math.abs(dy) > 30) { dragged.current = true; step(dy > 0 ? 1 : -1); } }}
        onClick={() => { if (dragged.current) { dragged.current = false; return; } to(height === 'full' ? 'peek' : height === 'half' ? 'full' : 'half'); }}
        onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); step(1); } else if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); } }}>
        <span aria-hidden="true" />
      </button>
      <div className="tab-sheet-tabs" role="tablist" aria-label={t.sheet}>
        {tabs.map((x, i) => (
          <button key={x.id} id={tabId(x.id)} ref={(el) => { if (el) tabRefs.current.set(x.id, el); else tabRefs.current.delete(x.id); }}
            type="button" role="tab" aria-selected={x.id === active} aria-controls={panelId(x.id)} tabIndex={x.id === active ? 0 : -1}
            className="tab-sheet-tab" data-tour={x.id} onClick={() => { show(x.id); if (height === 'peek') setTall(false); }} onKeyDown={(e) => onTabKey(e, i)}>
            {x.icon}<span>{x.label}</span>
          </button>
        ))}
      </div>
      {tabs.map((x) => (
        <div key={x.id} id={panelId(x.id)} role="tabpanel" aria-labelledby={tabId(x.id)} className="tab-sheet-body sheet-body" tabIndex={0} hidden={height === 'peek' || x.id !== active}>
          {x.content}
        </div>
      ))}
    </section>
  );
}
