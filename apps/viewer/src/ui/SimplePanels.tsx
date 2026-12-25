// The panels of the simple interface: a tab strip "Stories | Layers | Data | Analyses | Time" with text in the top
// bar (a bottom bar under 1200 px, the panel then a bottom sheet), every panel closed at the first visit and
// remembered per browser (core/ui-simple.ts). Each tab is an APG disclosure (aria-expanded, aria-controls on a panel
// that is always in the DOM, hidden while closed); a click on the open tab closes it; Escape inside a panel closes
// it and gives the focus back to its tab. Stories opens on the left, the four others share the right side, one at a
// time.
import { Suspense, useEffect, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { Activity, BookOpen, ChevronsUp, ChevronsDown, Clock, Database, Layers, X } from 'lucide-react';
import { SHOWN_TABS, TAB_LABELS, getPanels, isOpen, panelKeyText, panelOfKey, setPanels, subscribePanels, toggled, togglePanel, type OpenPanels, type PanelTab } from '../core/ui-simple';
import { slotId } from '../core/tool-groups';
import { installSimpleUiCss } from './simple-ui-css';
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';
import { toolList, type ToolDef, type ToolProps } from './ToolColumn';
import { menuTools } from './SimpleTools';
import { RightColumn } from './RightColumn';
import type { Lang } from '../core/types';
import { PUBLIC } from '../core/public-build';
import { media } from '../core/breakpoints';
import { RIGHT_PARTS, rightPanelBottom } from './right-panel-reach';

// The public build's narrow screen has one sheet with its tabs inside.
const TabSheet = lazy(() => import('./TabSheet').then((m) => ({ default: m.TabSheet })));

export const panelDomId = (id: PanelTab) => `od-panel-${id}`;
export const tabDomId = (id: PanelTab, where: 'top' | 'bottom') => `od-tab-${where}-${id}`;
const ICONS: Record<PanelTab, typeof Layers> = { stories: BookOpen, layers: Layers, data: Database, analyses: Activity, time: Clock };

const T = {
  en: { strip: 'Panels', close: (n: string) => `Close ${n}`, samples: 'Map stories', time: (s: string) => `Time, ${s}`, layersOn: (n: number) => `Layers ${n} on`, on: 'on', empty: 'Nothing here for this place yet.', grow: 'Make the panel taller', shrink: 'Make the panel shorter', draw: 'Draw & measure', tools: 'Tools', sources: 'Where the data comes from' },
  ro: { strip: 'Panouri', close: (n: string) => `Închide ${n}`, samples: 'Povești pe hartă', time: (s: string) => `Timp, ${s}`, layersOn: (n: number) => `Straturi ${n} pornite`, on: 'pornite', empty: 'Nimic aici pentru acest loc deocamdată.', grow: 'Mărește panoul', shrink: 'Micșorează panoul', draw: 'Desenează și măsoară', tools: 'Unelte', sources: 'Sursele datelor' },
};

/** Narrow screens (under 1200 px, as the Shell's): the panels become bottom sheets and the strip a bottom bar. */
export function useNarrowScreen(): boolean {
  const q = media('--below-large');
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** The open panels, from the shared store. */
export function usePanels(): OpenPanels {
  return useSyncExternalStore(subscribePanels, getPanels, getPanels);
}

/** Focus a panel's tab (the visible strip's: the top one on a wide screen, the bottom one on a narrow one). */
function focusTab(id: PanelTab) {
  requestAnimationFrame(() => {
    const el = [tabDomId(id, 'top'), tabDomId(id, 'bottom')].map((x) => document.getElementById(x)).find((b) => b && b.getClientRects().length > 0) ?? document.getElementById(tabDomId(id, 'top'));
    el?.focus();
  });
}

export function PanelTabs({ lang, where, timeLabel, layerCount = 0 }: { lang: Lang; where: 'top' | 'bottom'; timeLabel?: string; layerCount?: number }) {
  const open = usePanels();
  const t = T[lang];
  useEffect(() => { installSimpleUiCss(); }, []);
  const tabs = SHOWN_TABS;
  const list = (
    <ul className="od-tabs">
      {tabs.map((p) => {
        const Icon = ICONS[p];
        const name = TAB_LABELS[p][lang];
        // Time shows the clock on a wide bar; Layers says how many layers are on
        const clock = p === 'time' && where === 'top' && timeLabel ? timeLabel : null;
        // The Layers count is read from the button's own text (name, count, a hidden word), not an aria-label: axe
        // compared the visible "Layers" + badge "3" with the label and failed (label-content-name-mismatch, every
        // story in CI)
        const label = clock ? t.time(clock) : undefined;
        const onWord = t.layersOn(layerCount).slice(`${name} ${layerCount}`.length);
        return (
          <li key={p}>
            <button id={tabDomId(p, where)} type="button" className="od-tab" data-tour={p} aria-expanded={isOpen(open, p)} aria-controls={panelDomId(p)} aria-label={label}
              aria-keyshortcuts={panelKeyText(p)} title={`${p === 'stories' ? t.samples : name} (${panelKeyText(p)})`} onClick={() => togglePanel(p, where === 'bottom')}>
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              {clock ? <span className="mono">{clock}</span> : <span>{name}</span>}
              {p === 'layers' && layerCount > 0 && <>{' '}<span className="od-badge">{layerCount}</span><span className="visually-hidden">{onWord}</span></>}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return where === 'top'
    ? <nav className="hud-cell hud-tabs" aria-label={t.strip}>{list}</nav>
    : <nav className="od-bottom-bar" aria-label={t.strip}>{list}</nav>;
}

interface Props {
  lang: Lang;
  narrow: boolean;
  /** A story plays: its own panel (the story HUD) takes the left side, the list is not shown. */
  playing?: boolean;
  stories: ReactNode;
  /** The layer stack and the inspector (put together in ui/RightColumn.tsx on a wide screen). */
  layers: ReactNode;
  inspector: ReactNode;
  timeControl: ReactNode;
  tools: ToolProps;
}

/** The tools of a panel as text buttons (the same toolList as the Tools menu: one code, two places). */
const toolButtons = (list: ToolDef[]) => list.map((d) => (
  <button key={d.id} type="button" className="od-tool" aria-pressed={d.pressed} onClick={d.onClick}>{d.icon}<span>{d.label}</span></button>
));

export function SimplePanels({ lang, narrow, playing = false, stories, layers, inspector, timeControl, tools }: Props) {
  const open = usePanels();
  const t = T[lang];
  const [tall, setTall] = useState(false);
  useEffect(() => { installSimpleUiCss(); }, []);
  // the right side's state on <html>'s shell (the map's controls and the tools step left of an open right panel)
  useEffect(() => {
    const shell = document.querySelector('.app-shell');
    shell?.classList.toggle('is-sheet-open', narrow && !!(open.right || open.left));
    // The map's controls stand top right, so any open right panel moves them left of it
    shell?.classList.toggle('has-right-panel', !narrow && !!open.right);
    // The controls step left only when the right panel reaches down to them; a short panel (Data, Analyses) leaves
    // them at the edge, under it.
    const panel = !narrow && open.right ? document.getElementById(panelDomId(open.right)) : null;
    const place = () => {
      if (!panel) { shell?.classList.remove('is-right-open'); return; }
      const rail = [document.querySelector('.od-simple-tools .od-maptools'), document.querySelector('.map-stage .maplibregl-ctrl-bottom-right')]
        .map((el) => el?.getBoundingClientRect().top ?? Infinity).filter((y) => y > 0);
      const top = rail.length ? Math.min(...rail) : 0;
      shell?.classList.toggle('is-right-open', rightPanelBottom(panel) + 8 > top);
    };
    place();
    const ro = panel ? new ResizeObserver(place) : null;
    // Layers' column mounts after the panel opens (its stack is lazy): watched as it comes, and measured again then
    const watch = () => { panel?.querySelectorAll(RIGHT_PARTS).forEach((el) => ro?.observe(el)); place(); };
    const mo = panel && typeof MutationObserver !== 'undefined' ? new MutationObserver(watch) : null;
    if (panel) { ro?.observe(panel); watch(); mo?.observe(panel, { childList: true, subtree: true }); }
    window.addEventListener('resize', place);
    return () => { ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', place); shell?.classList.remove('is-right-open'); shell?.classList.remove('is-sheet-open'); shell?.classList.remove('has-right-panel'); };
  }, [open, narrow]);
  // Alt+Shift+1..5 open or close the panels in the strip's order (core/ui-simple.ts PANEL_KEYS); the focus goes to the
  // panel's tab, so a screen reader says "Layers, expanded" or "collapsed"
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      const p = panelOfKey(e);
      if (!p) return;
      e.preventDefault();
      togglePanel(p, narrow);
      focusTab(p);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [narrow]);
  const groups = menuTools(toolList(tools));
  const closeTo = (p: PanelTab) => { setPanels(toggled(getPanels(), p)); focusTab(p); };
  const onKey = (p: PanelTab) => (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeTo(p); } };
  const head = (p: PanelTab) => (
    <div className="od-panel-head">
      <h2>{TAB_LABELS[p][lang]}</h2>
      <button type="button" className="od-close" aria-label={t.close(TAB_LABELS[p][lang])} onClick={() => closeTo(p)}><X size={18} strokeWidth={1.5} aria-hidden="true" /></button>
    </div>
  );
  const slot = (panel: string, section: string) => <div id={slotId({ panel: panel as never, section: section as never })} className="od-slot" />;
  const content: Record<PanelTab, ReactNode> = {
    stories: <>{playing ? null : stories}{slot('stories', 'main')}</>,
    layers: <>{narrow ? <>{layers}{inspector}</> : <RightColumn lang={lang} layers={layers} inspector={inspector} />}{slot('layers', 'main')}</>,
    data: <>{toolButtons(groups.data)}{slot('data', 'main')}</>,
    analyses: <>
      <h3>{t.draw}</h3>{slot('analyses', 'draw')}
      <h3>{t.tools}</h3>{toolButtons(groups.measure)}{slot('analyses', 'main')}
    </>,
    time: <>{timeControl}{slot('time', 'main')}</>,
  };
  // own-frame panels (Data, Analyses) carry a head with a close button; Stories, Layers and Time are framed by their
  // own components and close from their tab or with Escape
  const framed = (p: PanelTab) => p === 'data' || p === 'analyses';
  // while a story plays its clock stays on screen, as before (not written anywhere)
  const shownOpen = (p: PanelTab) => isOpen(open, p) || (p === 'time' && playing);
  // The public build's Data tab also says where the data comes from (the about page's credits)
  if (PUBLIC) content.data = <>{content.data}<a className="od-tool" href={`about.html${lang === 'ro' ? '?lang=ro' : ''}#credits`}><Database size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.sources}</span></a></>;
  if (narrow) {
    const shown = open.right ?? open.left;
    if (PUBLIC) return (
      <Suspense fallback={null}>
        <TabSheet lang={lang} open={open} tall={tall} setTall={setTall}
          tabs={SHOWN_TABS.map((p) => { const Icon = ICONS[p]; return { id: p, label: TAB_LABELS[p][lang], icon: <Icon size={16} strokeWidth={1.5} aria-hidden="true" />, content: content[p] }; })} />
      </Suspense>
    );
    return (
      <>
        {SHOWN_TABS.map((p) => (
          <section key={p} id={panelDomId(p)} className={`od-sheet sheet${tall ? ' is-full' : ''}`} aria-label={TAB_LABELS[p][lang]} hidden={shown !== p} onKeyDown={onKey(p)}>
            <div className="od-panel-head">
              <h2>{TAB_LABELS[p][lang]}</h2>
              <span>
                <button type="button" className="od-close" aria-label={tall ? t.shrink : t.grow} onClick={() => setTall((v) => !v)}>{tall ? <ChevronsDown size={18} strokeWidth={1.5} aria-hidden="true" /> : <ChevronsUp size={18} strokeWidth={1.5} aria-hidden="true" />}</button>
                <button type="button" className="od-close" aria-label={t.close(TAB_LABELS[p][lang])} onClick={() => closeTo(p)}><X size={18} strokeWidth={1.5} aria-hidden="true" /></button>
              </span>
            </div>
            <div className="sheet-body">{content[p]}</div>
          </section>
        ))}
        <PanelTabs lang={lang} where="bottom" />
      </>
    );
  }
  return (
    <>
      {SHOWN_TABS.map((p) => framed(p) ? (
        <section key={p} id={panelDomId(p)} className="panel od-side-panel" aria-label={TAB_LABELS[p][lang]} hidden={!isOpen(open, p)} onKeyDown={onKey(p)}>
          {head(p)}
          {content[p]}
        </section>
      ) : (
        <div key={p} id={panelDomId(p)} role="region" aria-label={TAB_LABELS[p][lang]} hidden={!shownOpen(p)} style={{ display: shownOpen(p) ? 'contents' : 'none' }} onKeyDown={onKey(p)}>
          {content[p]}
        </div>
      ))}
    </>
  );
}
