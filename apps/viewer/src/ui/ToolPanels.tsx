// The tools regrouped: the same tools as ToolColumn (toolList), placed by core/tool-groups.ts into the map's own
// controls (`mapctl`, a toolbar) and the panels of the approved layout. The panel buttons are disclosures (APG:
// aria-expanded / aria-controls; one panel open at a time; Escape closes it and gives the focus back to its button).
// The panels stay in the DOM while closed (`hidden`): each section holds a slot the adopted tools' toggles are drawn
// into (adopt/HostUi.tsx, by ADOPT_PLACES). Without the flag nothing here mounts.
import './ToolPanels.styles.css';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Activity, BookOpen, Clock, Database, Layers, Lock, Ruler, Telescope } from 'lucide-react';
import { PANEL_LABELS, PANEL_ORDER, SECTIONS_OF, SECTION_LABELS, TOOL_PLACES, panelsFlagOn, slotId, type PanelId } from '../core/tool-groups';
import { toolList, type ToolDef, type ToolProps } from './ToolColumn';

import { catalogPair } from '../i18n';
/** Whether this visit asked for the regrouped panels. */
export const panelsLayoutOn = (search: string = typeof location !== 'undefined' ? location.search : ''): boolean => panelsFlagOn(search);

const ICONS: Record<PanelId, typeof Layers> = { map: Layers, layers: Layers, analyses: Activity, time: Clock, data: Database, explore: Telescope, stories: BookOpen, studio: Lock };

const T = catalogPair('toolPanels');

export function ToolPanels(props: ToolProps & { studio?: boolean }) {
  const { lang } = props;
  const t = T[lang];
  const id = useId();
  const [open, setOpen] = useState<PanelId | null>(null);
  const buttons = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({});
  const list = toolList(props);
  const placed = (d: ToolDef) => TOOL_PLACES[d.id] ?? { panel: 'explore' as const, section: 'main' as const };
  const map = list.filter((d) => placed(d).panel === 'map');
  const panels = PANEL_ORDER.filter((p) => p !== 'studio' || !!props.studio);
  const toggle = (p: PanelId) => setOpen((o) => (o === p ? null : p));
  const closeTo = (p: PanelId) => { setOpen(null); requestAnimationFrame(() => buttons.current[p]?.focus()); };
  const onPanelKey = (p: PanelId) => (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeTo(p); } };
  const tool = (d: ToolDef, withText: boolean) => (
    <button key={d.id} type="button" className={withText ? 'od-tool' : 'tool'} aria-label={withText ? undefined : d.label} title={d.label} aria-pressed={d.pressed} onClick={d.onClick}>
      {d.icon}{withText && <span>{d.label}</span>}
    </button>
  );

  return (
    <div className="od-panels" data-zone="mapctl">
      <div className="od-mapctl" role="toolbar" aria-label={t.mapctl} aria-orientation="vertical">
        {map.map((d) => tool(d, false))}
        <button type="button" className="tool" aria-label={t.measure} title={t.measure} aria-expanded={open === 'analyses'} aria-controls={`${id}-analyses`} onClick={() => setOpen('analyses')}>
          <Ruler size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <nav className="od-nav" aria-label={t.nav} data-zone="nav">
        <ul>
          {panels.map((p) => {
            const Icon = ICONS[p];
            return (
              <li key={p}>
                <button ref={(el) => { buttons.current[p] = el; }} type="button" className="od-nav-button" aria-expanded={open === p} aria-controls={`${id}-${p}`} onClick={() => toggle(p)}>
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" /><span>{PANEL_LABELS[p][lang]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {panels.map((p) => {
        const here = list.filter((d) => placed(d).panel === p);
        return (
          <section key={p} id={`${id}-${p}`} className="od-panel panel" aria-labelledby={`${id}-${p}-h`} hidden={open !== p} onKeyDown={onPanelKey(p)} data-zone="left">
            <h2 id={`${id}-${p}-h`}>{PANEL_LABELS[p][lang]}</h2>
            {SECTIONS_OF[p].map((s) => {
              const tools = here.filter((d) => placed(d).section === s);
              const slot = slotId({ panel: p, section: s });
              return (
                <div key={s} className="od-section" role="group" aria-labelledby={`${id}-${p}-${s}`}>
                  <h3 id={`${id}-${p}-${s}`} className={SECTIONS_OF[p].length === 1 ? 'visually-hidden' : undefined}>{SECTION_LABELS[s][lang]}</h3>
                  {tools.map((d) => tool(d, true))}
                  {/* the adopted tools' toggles land here (adopt/HostUi.tsx) */}
                  <div id={slot} className="od-slot" />
                  <p className="od-empty small muted">{t.empty}</p>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
