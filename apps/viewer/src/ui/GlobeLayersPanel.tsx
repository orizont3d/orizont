// The layers panel of the global view (GLOBAL-VIEW F3, only with ?global=1). The same pattern as the search panel under
// the header: a non-modal panel, collapsible with an APG disclosure button. Each layer is an APG switch with its source,
// tier, kind (Measured / Estimated / Scenario) and read time; one time slider (a native range = the APG slider) drives
// every layer; a second disclosure holds the accessible alternative: a table of what is on the globe (what, where,
// value, time, source). aria-live (polite) says a layer's change of state only, never each update. Targets are 44 px.
import { useEffect, useId, useRef, useState } from 'react';
import type { Lang } from '../core/types';
import type { Profile } from '../core/profile';
import { SLIDER_MAX_DAYS, daysFromPosition, panelKey, sliderPosition, sliderText, type GlobeLayerId, type LayerRow, type TableRow } from '../core/global-layers';

const T = {
  en: { panel: 'Global layers', show: 'Layers', hide: 'Hide layers', time: 'Time, shared by every layer', now: 'Live', back: `${SLIDER_MAX_DAYS} days back`, table: 'Table of what is on the globe', tableShow: 'Show the table', tableHide: 'Hide the table',
    cols: ['Layer', 'What', 'Where', 'Value', 'Time', 'Source'], empty: 'No layer is on.', source: 'Source', read: 'Read', nb: 'Layers that do not know the past turn off for a past moment; none shows today in its place.', commercial: 'Commercial profile: layers of tier B or D are not offered.' },
  ro: { panel: 'Straturi globale', show: 'Straturi', hide: 'Ascunde straturile', time: 'Timp, comun tuturor straturilor', now: 'În timp real', back: `${SLIDER_MAX_DAYS} zile în urmă`, table: 'Tabelul cu ce se vede pe glob', tableShow: 'Arată tabelul', tableHide: 'Ascunde tabelul',
    cols: ['Strat', 'Ce', 'Unde', 'Valoare', 'Moment', 'Sursă'], empty: 'Niciun strat nu este pornit.', source: 'Sursă', read: 'Citit', nb: 'Straturile care nu cunosc trecutul se opresc pentru un moment din trecut; niciunul nu arată ziua de azi în locul lui.', commercial: 'Profil comercial: straturile de nivel B sau D nu sunt oferite.' },
};

interface Props {
  lang: Lang; profile: Profile; rows: LayerRow[]; table: TableRow[]; now: Date;
  /** 0 = live, 1..30 = days back (the app's `when`). */
  slider: number; onSlider: (v: number) => void; onToggle: (id: GlobeLayerId) => void;
  /** The panel starts open. */
  defaultOpen?: boolean;
}

export function GlobeLayersPanel({ lang, profile, rows, table, now, slider, onSlider, onToggle, defaultOpen = true }: Props) {
  const t = T[lang];
  const uid = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [tableOpen, setTableOpen] = useState(false);
  const toggleBtn = useRef<HTMLButtonElement>(null);
  // aria-live: only a layer's CHANGE of state is said.
  const prev = useRef<Record<string, string>>({});
  const [said, setSaid] = useState('');
  useEffect(() => {
    const changed = rows.filter((r) => prev.current[r.id] !== undefined && prev.current[r.id] !== r.status).map((r) => `${r.label}: ${r.statusText}`);
    prev.current = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    if (changed.length) setSaid(changed.join('. '));
  }, [rows]);
  // Open, the panel stands in for the start's panel under it (index.css hides that one, unless a place's card is open):
  // a focus left or landing there (the switch that opened this panel, "Back to places" of a card) comes to this
  // panel's first button, a frame later (once the card is gone), so the keyboard is never on something hidden.
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const check = () => {
      const a = document.activeElement as HTMLElement | null;
      if (a?.closest?.('.panel.home') && !document.querySelector('.start-card')) toggleBtn.current?.focus();
    };
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(check); };
    check();
    document.addEventListener('focusin', later);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('focusin', later); };
  }, [open]);
  const key = (e: React.KeyboardEvent) => { if (panelKey(e.key, open) === 'close') { e.stopPropagation(); setOpen(false); toggleBtn.current?.focus(); } };
  return (
    <section className="gl-panel panel" aria-label={t.panel} onKeyDown={key}>
      <button ref={toggleBtn} type="button" className="gl-disclosure" aria-expanded={open} aria-controls={`${uid}-body`} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> {open ? t.hide : t.show}
      </button>
      <div id={`${uid}-body`} hidden={!open} className="gl-body">
        <ul className="gl-list">
          {rows.map((r) => (
            <li key={r.id} className="gl-row">
              <button type="button" role="switch" aria-checked={r.on} aria-describedby={`${uid}-${r.id}`} className="gl-switch" onClick={() => onToggle(r.id)}>
                <span className="gl-track" aria-hidden="true"><span className="gl-thumb" /></span>
                <span className="gl-label">{r.label}</span>
              </button>
              <p id={`${uid}-${r.id}`} className="gl-meta small">
                {r.what}. {t.source}: {r.source}. <span className="gl-tier" data-tier={r.tier}>{r.tierText}</span>, <span className="gl-kind" data-kind={r.kind}>{r.kindText}</span>. {t.read}: {r.read}.
                {r.on && <strong className="gl-status"> {r.statusText}.</strong>}
              </p>
            </li>
          ))}
        </ul>
        {profile === 'commercial' && <p className="small muted">{t.commercial}</p>}
        <div className="gl-time">
          <label htmlFor={`${uid}-time`} className="eyebrow">{t.time}</label>
          <input id={`${uid}-time`} type="range" min={0} max={SLIDER_MAX_DAYS} step={1} value={sliderPosition(slider)} aria-valuetext={sliderText(slider, now, lang)} onChange={(e) => onSlider(daysFromPosition(Number(e.target.value)))} />
          <div className="gl-scale small mono" aria-hidden="true"><span>{t.back}</span><span>{t.now}</span></div>
          <p className="small muted" aria-live="off">{sliderText(slider, now, lang)}. {t.nb}</p>
        </div>
        <button type="button" className="gl-disclosure" aria-expanded={tableOpen} aria-controls={`${uid}-table`} onClick={() => setTableOpen((o) => !o)}>
          <span aria-hidden="true">{tableOpen ? '▾' : '▸'}</span> {tableOpen ? t.tableHide : t.tableShow}
        </button>
        <div id={`${uid}-table`} hidden={!tableOpen} className="gl-table-wrap" role="region" aria-label={t.table} tabIndex={0}>
          {table.length === 0 ? <p className="small">{t.empty}</p> : (
            <table className="gl-table">
              <caption className="visually-hidden">{t.table}</caption>
              <thead><tr>{t.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={`${r.layer}-${i}`}>
                    <th scope="row">{rows.find((x) => x.id === r.layer)?.label ?? r.layer}</th>
                    <td>{r.what}</td><td>{r.where}</td><td>{r.value}</td><td>{r.time}</td><td>{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="visually-hidden" aria-live="polite" role="status">{said}</div>
      </div>
    </section>
  );
}
