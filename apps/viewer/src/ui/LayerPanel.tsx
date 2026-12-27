import { useState } from 'react';
// The layer stack: modules by category, each with a discreet source indicator (OSM / OVERTURE / LOCAL...), and
// the tooltip that says when a local source replaces the global one.
import { EmptyState } from './EmptyState';
import { layerCounter, layerCounterText } from '../core/layer-counter';
import type { OdModule } from '../core/module';
import { toggleWidget, WIDGET_LABEL, WIDGETS, type Widget } from '../core/screen-widgets';
import type { Lang, Place, Theme } from '../core/types';
import type { ModuleOrder } from './useModuleOrder';
import { TREAPTA_LABEL, treaptaLine, type Resolution } from '../core/layer-cascade/resolve';
import { layerStatus, STATUS_FLAG, STATUS_LABEL } from '../core/layer-status';
import { parseFlags } from '@orizont3d/core/feature-flags';

/** The layer's status (Official / Modeled / Drawn) in its switch, outside the public build and only with
 *  `?f=statut-strat` in the link. */
export const statusShown = () => import.meta.env.VITE_PUBLIC !== '1' && typeof location !== 'undefined' && parseFlags(location.search, [STATUS_FLAG]).length > 0;

import { catalogPair } from '../i18n';
interface Props {
  available: OdModule[];
  activeIds: string[];
  inspectId?: string;
  place: Place;
  theme: Theme;
  lang: Lang;
  /** Objects of each active module drawn on screen (the count next to the name). */
  counts?: Record<string, number>;
  /** Opacity of raster modules (0-1), where set. */
  opacity?: Record<string, number>;
  onToggle: (mod: OdModule, on: boolean) => void;
  onInspect: (id: string) => void;
  onOpacity?: (id: string, value: number) => void;
  /** Turn every offered module on, or everything off. */
  onAll?: (on: boolean) => void;
  /** The screen instruments (element 14), switched like layers. */
  widgets?: { shown: Widget[]; onSet: (shown: Widget[]) => void; /** The simple interface lists "Nearby towns" (the
   *  old layout does not): `available` says whether this place has the data (its `neighbours` source); without it the
   *  row is there but off and disabled, with the reason (null over wrong). */ towns?: { available: boolean } };
  /** The 3D map stands on the default relief (core/default-relief.ts): the terrain layer's row, unticked, says why the
   *  ground is raised without it. */
  defaultRelief?: boolean;
  /** The drawing order of the active modules, top first, with up / down buttons and dragging. */
  order?: ModuleOrder | null;
  /** The offered layers this place has no own data for, each with its cascade answer (a global copy drawn by the
   *  base map, or data unavailable with the reason). Listed apart, off, never silent. */
  cascade?: { module: OdModule; res: Resolution; /** The map draws its global file (a checkbox, as any layer). */ drawn?: boolean }[];
}

const T = catalogPair('layerPanel');

/** Categories of the layer stack; a module not listed here goes last. */
const CATEGORIES: { id: string; label: Record<Lang, string>; modules: string[] }[] = [
  { id: 'oras', label: { ro: 'Oraș', en: 'City' }, modules: ['cladiri-3d', 'cladiri-an', 'crestere', 'hexagoane', 'utopie', 'vedere', 'istorie', 'istorie-50k', 'istorie-100k', 'istorie-200k', 'istorie-veche', 'harta-2022'] },
  { id: 'mobilitate', label: { ro: 'Mobilitate', en: 'Mobility' }, modules: ['transport'] },
  { id: 'natura', label: { ro: 'Natură', en: 'Nature' }, modules: ['copaci', 'ape', 'relief'] },
  { id: 'clima', label: { ro: 'Climă', en: 'Climate' }, modules: ['aer', 'zgomot', 'sesizari-zgomot'] },
  { id: 'energie', label: { ro: 'Energie', en: 'Energy' }, modules: ['energie'] },
  { id: 'oameni', label: { ro: 'Oameni', en: 'People' }, modules: ['servicii', 'gust'] },
];
const OTHER = { ro: 'Alte', en: 'Other' };

/** Credits that name a global source; anything else is the place's own data. */
const GLOBAL = new Set(['osm', 'overture', 'copernicus', 'ghsl', 'pvgis', 'open-meteo', 'sensor-community', 'viirs', 'terrarium', 'openfreemap', 'usgs']);

/** "OSM", "OVERTURE", "COMUNITATE / LOCAL": one tag per source the module credits (two when it merges two). */
function sourceTag(mod: OdModule, place: Place): { tag: string; local: boolean } {
  const keys = mod.credits(place).filter(Boolean).slice(0, 2);
  if (!keys.length) keys.push(place.sources[mod.requires[0]]?.credit ?? '');
  const tags = keys.map((k) => (GLOBAL.has(k) ? k.toUpperCase().replace('SENSOR-COMMUNITY', 'COMUNITATE') : 'LOCAL'));
  return { tag: [...new Set(tags)].join(' / '), local: tags.includes('LOCAL') };
}

export function LayerPanel({ available, activeIds, inspectId, place, theme, lang, counts = {}, opacity = {}, onToggle, onInspect, onOpacity, onAll, widgets, order, cascade = [], defaultRelief = false }: Props) {
  const t = T[lang];
  const withStatus = statusShown();
  const [said, setSaid] = useState('');
  const [drag, setDrag] = useState<string | null>(null);
  const titleOf = (id: string) => available.find((m) => m.id === id)?.title[lang] ?? id;
  const moveBy = (id: string, dir: -1 | 1) => { if (!order) return; const i = order.ids.indexOf(id); const j = Math.max(0, Math.min(order.ids.length - 1, i + dir)); order.move(id, dir); setSaid(`${titleOf(id)} ${t.moved}: ${j + 1} ${t.of} ${order.ids.length}`); };
  const count = layerCounterText(layerCounter({ available, activeIds, counts }), lang);
  const placed = new Set<string>();
  const groups = CATEGORIES.map((c) => ({ ...c, items: available.filter((m) => c.modules.includes(m.id) && !placed.has(m.id) && placed.add(m.id)) })).filter((g) => g.items.length);
  const rest = available.filter((m) => !placed.has(m.id));
  if (rest.length) groups.push({ id: 'alte', label: OTHER, modules: [], items: rest });
  return (
    <aside className="panel layers" aria-labelledby="straturi-titlu">
      <div className="panel-heading row">
        <span className="eyebrow" id="straturi-titlu">{t.eyebrow}</span>
        <span className="active-count mono" title={count.long}><span aria-hidden="true">{count.short}</span><span className="visually-hidden">{count.long}</span></span>
      </div>
      {onAll && (
        <div className="layer-all">
          <button type="button" className="text-button" onClick={() => onAll(true)}>{t.allOn}</button>
          <button type="button" className="text-button" onClick={() => onAll(false)} disabled={!activeIds.length}>{t.allOff}</button>
        </div>
      )}
      {order && order.ids.length > 1 && (
        <fieldset className="layer-group layer-order">
          <legend className="group-label">{t.order}</legend>
          <p className="hint">{t.orderHint}</p>
          <ol aria-label={t.order}>
            {order.ids.map((id, i) => (
              <li key={id} className={`layer-row${drag === id ? ' is-dragging' : ''}`} draggable onDragStart={(e) => { setDrag(id); e.dataTransfer?.setData('text/plain', id); }} onDragEnd={() => setDrag(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag && drag !== id) { order.moveToIndex(drag, i); setSaid(`${titleOf(drag)} ${t.moved}: ${i + 1} ${t.of} ${order.ids.length}`); } setDrag(null); }}>
                <span className="drag-handle" aria-hidden="true">⋮⋮</span>
                <span className="order-name">{titleOf(id)}</span>
                <button type="button" className="icon-button" aria-label={`${t.up}: ${titleOf(id)}`} disabled={i === 0} onClick={() => moveBy(id, -1)}>↑</button>
                <button type="button" className="icon-button" aria-label={`${t.down}: ${titleOf(id)}`} disabled={i === order.ids.length - 1} onClick={() => moveBy(id, 1)}>↓</button>
              </li>
            ))}
          </ol>
          <p className="visually-hidden" role="status" aria-live="polite">{said}</p>
        </fieldset>
      )}
      <div className="layer-groups">
        {!available.length && <EmptyState title={t.noneTitle} hint={t.noneHint} />}
        {groups.map((g) => (
          <fieldset key={g.id} className="layer-group">
            <legend className="group-label">{g.label[lang]}</legend>
            {g.items.map((mod) => {
              const on = activeIds.includes(mod.id);
              const src = sourceTag(mod, place);
              const raster = on && onOpacity && mod.layers(theme).some((l) => l.type === 'raster');
              const n = on && mod.counted !== false ? counts[mod.id] : undefined;
              const st = withStatus ? layerStatus(mod) : null;
              const note = defaultRelief && !on && mod.id === 'relief' ? `n-${mod.id}` : undefined;
              return (
                <div key={mod.id} className={`layer-row ${on ? 'is-on' : ''} ${mod.id === inspectId ? 'selected' : ''}`}>
                  <input id={`l-${mod.id}`} type="checkbox" checked={on} aria-describedby={note} onChange={(e) => onToggle(mod, e.target.checked)} />
                  <label htmlFor={`l-${mod.id}`}>{mod.title[lang]}{st && <small className="mono layer-status"><span className="visually-hidden">, </span>{STATUS_LABEL[lang][st]}</small>}{typeof n === 'number' && n > 0 && <small className="mono count" title={t.inView}> {n.toLocaleString(lang)}</small>}</label>
                  {on && <button type="button" className="inspect-button" aria-label={`${t.inspect}: ${mod.title[lang]}`} onClick={() => onInspect(mod.id)}>▸</button>}
                  <small className="mono source-tag" title={src.local ? t.local : undefined}>{src.tag}</small>
                  {raster && <input type="range" className="opacity" min={0.1} max={1} step={0.05} value={opacity[mod.id] ?? 1} aria-label={`${t.opacity}: ${mod.title[lang]}`} onChange={(e) => onOpacity(mod.id, Number(e.target.value))} />}
                  {note && <small id={note} className="layer-note relief-note">{t.defaultRelief}</small>}
                </div>
              );
            })}
          </fieldset>
        ))}
        {cascade.length > 0 && (
          <fieldset className="layer-group cascade-group" aria-describedby="cascade-hint">
            <legend className="group-label">{t.cascade}</legend>
            <p className="hint" id="cascade-hint">{t.cascadeHint}</p>
            <ul className="cascade-list">
              {cascade.map(({ module: mod, res, drawn }) => (
                <li key={mod.id} className={`layer-row cascade-row is-${res.source} ${drawn && activeIds.includes(mod.id) ? 'is-on' : ''}`} data-treapta={res.treapta ?? 'none'}>
                  {drawn
                    ? <><input id={`l-${mod.id}`} type="checkbox" checked={activeIds.includes(mod.id)} aria-describedby={`c-${mod.id}`} onChange={(e) => onToggle(mod, e.target.checked)} /><label htmlFor={`l-${mod.id}`} className="cascade-name">{mod.title[lang]}</label></>
                    : <span className="cascade-name">{mod.title[lang]}</span>}
                  <small className="mono source-tag">{res.treapta ? TREAPTA_LABEL[res.treapta][lang].toUpperCase() : t.unavailableTag.toUpperCase()}</small>
                  <small className="layer-note" id={`c-${mod.id}`} role={res.source === 'unavailable' ? 'note' : undefined}>{treaptaLine(res, lang)}</small>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {widgets && (
          <fieldset className="layer-group screen-group">
            <legend className="group-label">{t.screen}</legend>
            {WIDGETS.filter((w) => w !== 'towns' || widgets.towns).map((w) => {
              const off = w === 'towns' && !widgets.towns?.available;
              return (
                <div key={w} className={`layer-row ${widgets.shown.includes(w) && !off ? 'is-on' : ''}`}>
                  <input id={`w-${w}`} type="checkbox" checked={widgets.shown.includes(w) && !off} disabled={off} aria-describedby={w === 'towns' ? 'w-towns-note' : undefined} onChange={(e) => widgets.onSet(toggleWidget(widgets.shown, w, e.target.checked))} />
                  <label htmlFor={`w-${w}`}>{WIDGET_LABEL[lang][w]}</label>
                  {w === 'towns' && <small id="w-towns-note" className="layer-note">{off ? t.townsNone : t.townsNote}</small>}
                </div>
              );
            })}
            <button type="button" className="text-button" disabled={!widgets.shown.length} onClick={() => widgets.onSet([])}>{t.clean}</button>
          </fieldset>
        )}
      </div>
    </aside>
  );
}
