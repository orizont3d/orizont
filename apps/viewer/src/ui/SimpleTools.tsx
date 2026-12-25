// The map's own tools in the simple interface: four buttons with visible text, 3D, Measure, Photo and "Tools"; "Tools"
// opens a menu of every other tool grouped by task (core/tool-menu.ts), each with its icon and its name. The menu is
// an APG disclosure (aria-expanded / aria-controls on its button), not a modal: Escape closes it and gives the focus
// back to "Tools". It stays in the DOM while closed (`hidden`), since the adopted tools draw their toggles into its
// slots (adopt/HostUi.tsx: the `map`, `explore` and `studio` places of ADOPT_PLACES).
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Box, Camera, CircleHelp, LayoutGrid, Ruler } from 'lucide-react';
import { slotId } from '../core/tool-groups';
import { DROPPED, GROUP_LABELS, MENU_GROUPS, TOOL_GROUP, type MenuGroup } from '../core/tool-menu';
import { openPanel, requestTour } from '../core/ui-simple';
import { toolList, type ToolDef, type ToolProps } from './ToolColumn';

import { catalogPair } from '../i18n';
const T = catalogPair('simpleTools');

/** The adopted tools' slots that live in the menu, by group (the panels hold the others). */
const SLOTS: Partial<Record<MenuGroup, { panel: 'map' | 'explore' | 'studio'; section: 'main' | 'exports' | 'editors' }[]>> = {
  look: [{ panel: 'map', section: 'main' }, { panel: 'explore', section: 'main' }],
  share: [{ panel: 'studio', section: 'exports' }],
  settings: [{ panel: 'studio', section: 'editors' }],
};

/** The menu's tools by group, in toolList's order; the dropped ones and those on the map's own buttons left out. */
export function menuTools(list: ToolDef[]): Record<MenuGroup, ToolDef[]> {
  const out = Object.fromEntries(MENU_GROUPS.map((g) => [g, [] as ToolDef[]])) as Record<MenuGroup, ToolDef[]>;
  for (const d of list) {
    if ((DROPPED as readonly string[]).includes(d.id)) continue;
    out[TOOL_GROUP[d.id] ?? 'look'].push(d);
  }
  return out;
}

export function SimpleTools(props: ToolProps & { narrow?: boolean }) {
  const { lang } = props;
  const t = T[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const list = toolList(props);
  const tilt = list.find((d) => d.id === 'tilt');
  const photo = list.find((d) => d.id === 'photo');
  const groups = menuTools(list);
  const close = (focus = true) => { setOpen(false); if (focus) requestAnimationFrame(() => button.current?.focus()); };
  const onMenuKey = (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); } };
  // a click outside closes the menu (the focus stays where the click put it)
  useEffect(() => {
    if (!open) return;
    const on = (e: PointerEvent) => { const el = e.target as Node; if (!menu.current?.contains(el) && !button.current?.contains(el)) setOpen(false); };
    document.addEventListener('pointerdown', on);
    return () => document.removeEventListener('pointerdown', on);
  }, [open]);
  const run = (d: ToolDef) => () => { d.onClick(); close(false); };
  const big = (key: string, icon: React.ReactNode, label: string, long: string, onClick: () => void, extra: Record<string, unknown> = {}) => (
    <button key={key} type="button" className="od-maptool" title={long} onClick={onClick} {...extra}>
      {icon}<span>{label}</span>
    </button>
  );
  return (
    <div className={`od-simple-tools${props.narrow ? ' is-narrow' : ''}`}>
      <div className="od-maptools" role="toolbar" aria-label={t.bar} aria-orientation="vertical">
        {!props.narrow && tilt && big('3d', <Box size={18} strokeWidth={1.5} aria-hidden="true" />, t.d3, t.d3Long, tilt.onClick, { 'aria-pressed': !!tilt.pressed, 'aria-label': t.d3Long })}
        {!props.narrow && big('measure', <Ruler size={18} strokeWidth={1.5} aria-hidden="true" />, t.measure, t.measureLong, () => openPanel('analyses'), { 'aria-label': t.measureLong })}
        {!props.narrow && photo && big('photo', <Camera size={18} strokeWidth={1.5} aria-hidden="true" />, t.photo, t.photoLong, photo.onClick, { 'aria-pressed': !!photo.pressed, 'aria-label': t.photoLong })}
        {big('tools', <LayoutGrid size={18} strokeWidth={1.5} aria-hidden="true" />, t.tools, t.toolsLong, () => setOpen((o) => !o), { ref: button, 'aria-expanded': open, 'aria-controls': `${id}-menu` })}
      </div>
      <div ref={menu} id={`${id}-menu`} className="od-tools-menu panel" role="region" aria-label={t.menu} hidden={!open} onKeyDown={onMenuKey}>
        {MENU_GROUPS.map((g) => {
          const tools = g === 'share' && props.narrow ? groups[g] : groups[g].filter((d) => !(d.id === 'photo' && !props.narrow));
          const extra = g === 'settings' ? [<button key="tour" type="button" className="od-tool" onClick={() => { close(false); requestTour(); }}><CircleHelp size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.tour}</span></button>] : [];
          return (
            <section key={g} className="od-tools-group" aria-labelledby={`${id}-${g}`}>
              <h3 id={`${id}-${g}`}>{GROUP_LABELS[g][lang]}</h3>
              {props.narrow && g === 'look' && tilt && <button type="button" className="od-tool" aria-pressed={!!tilt.pressed} onClick={run(tilt)}><Box size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.d3Long}</span></button>}
              {props.narrow && g === 'measure' && <button type="button" className="od-tool" onClick={() => { close(false); openPanel('analyses'); }}><Ruler size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.measureLong}</span></button>}
              {tools.map((d) => (
                <button key={d.id} type="button" className="od-tool" aria-pressed={d.pressed} onClick={run(d)}>{d.icon}<span>{d.label}</span></button>
              ))}
              {extra}
              {(SLOTS[g] ?? []).map((s) => <div key={slotId(s)} id={slotId(s)} className="od-slot" />)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
