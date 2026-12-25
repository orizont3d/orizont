// The place list as a tree, country > region > place (core/place-tree.ts), for the start globe's "Explore a place" and
// the top bar's place switcher. WAI-ARIA APG Tree View: one tab stop (roving tabindex); Up / Down move, Right opens a
// group or goes into it, Left closes it or goes to its parent, Home / End, Enter or Space picks a place. A field above
// filters every level (the groups open while it has words). Each group says how many places it holds; the place open
// now is marked (aria-selected, and in words for the eye: "open now").
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronRight, MapPin } from 'lucide-react';
import { placeTree } from '../core/place-tree';
import type { Lang, Place } from '../core/types';

const T = {
  en: { filter: 'Filter places', label: 'Places', none: 'No place matches.', now: 'open now', places: (n: number) => `${n} ${n === 1 ? 'place' : 'places'}` },
  ro: { filter: 'Filtrează locurile', label: 'Locuri', none: 'Niciun loc nu se potrivește.', now: 'deschis acum', places: (n: number) => `${n} ${n === 1 ? 'loc' : 'locuri'}` },
};

interface Row { key: string; level: 1 | 2 | 3; label: string; count?: number; parent?: string; placeId?: string; group: boolean }

export function PlaceTree({ places, lang, current, onPick, filterable = true }: { places: Place[]; lang: Lang; current?: string; onPick: (id: string) => void; filterable?: boolean }) {
  const t = T[lang];
  const id = useId();
  const [filter, setFilter] = useState('');
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const tree = useMemo(() => placeTree(places, lang, filter), [places, lang, filter]);
  const filtering = filter.trim().length > 0;
  const isOpen = (key: string) => filtering || !closed.has(key);
  // the rows shown, in reading order
  const rows: Row[] = [];
  for (const c of tree) {
    const ck = `c:${c.id}`;
    rows.push({ key: ck, level: 1, label: c.name, count: c.count, group: true });
    if (!isOpen(ck)) continue;
    for (const r of c.regions) {
      const rk = `r:${r.id}`;
      rows.push({ key: rk, level: 2, label: r.name, count: r.places.length, parent: ck, group: true });
      if (!isOpen(rk)) continue;
      for (const p of r.places) rows.push({ key: `p:${p.id}`, level: 3, label: p.name, parent: rk, placeId: p.id, group: false });
    }
  }
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const active = rows.find((r) => r.key === focusKey)?.key ?? rows.find((r) => r.placeId === current)?.key ?? rows[0]?.key;
  const els = useRef<Record<string, HTMLLIElement | null>>({});
  const move = (key: string | undefined) => { if (!key) return; setFocusKey(key); els.current[key]?.focus(); };
  const setOpen = (key: string, open: boolean) => setClosed((s) => { const n = new Set(s); if (open) n.delete(key); else n.add(key); return n; });
  const onKey = (r: Row) => (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget) return;
    const i = rows.findIndex((x) => x.key === r.key);
    const k = e.key;
    let handled = true;
    if (k === 'ArrowDown') move(rows[i + 1]?.key);
    else if (k === 'ArrowUp') move(rows[i - 1]?.key);
    else if (k === 'Home') move(rows[0]?.key);
    else if (k === 'End') move(rows[rows.length - 1]?.key);
    else if (k === 'ArrowRight') { if (r.group) { if (isOpen(r.key)) move(rows[i + 1]?.key); else setOpen(r.key, true); } }
    else if (k === 'ArrowLeft') { if (r.group && isOpen(r.key) && !filtering) setOpen(r.key, false); else move(r.parent); }
    else if (k === 'Enter' || k === ' ') { if (r.placeId) onPick(r.placeId); else if (!filtering) setOpen(r.key, !isOpen(r.key)); }
    else handled = false;
    if (handled) e.preventDefault();
  };
  // rows nest in the DOM as the tree does (role="group" under each open group)
  const render = (level: 1 | 2 | 3, parent?: string) => rows.filter((r) => r.level === level && r.parent === parent).map((r) => {
    const open = r.group ? isOpen(r.key) : undefined;
    const here = r.placeId !== undefined && r.placeId === current;
    return (
      <li key={r.key} ref={(el) => { els.current[r.key] = el; }} role="treeitem" aria-level={r.level} aria-expanded={open} aria-selected={r.group ? undefined : here}
        tabIndex={r.key === active ? 0 : -1} className={`place-tree-item level-${r.level}${here ? ' is-current' : ''}`} onKeyDown={onKey(r)} onFocus={() => setFocusKey(r.key)}
        onClick={(e) => { e.stopPropagation(); setFocusKey(r.key); if (r.placeId) onPick(r.placeId); else if (!filtering) setOpen(r.key, !open); }}>
        <span className="place-tree-row">
          {r.group ? (open ? <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" /> : <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />) : <MapPin size={14} strokeWidth={1.5} aria-hidden="true" />}
          <span className="place-tree-name">{r.label}</span>
          {r.count !== undefined && <span className="place-tree-count small muted">{t.places(r.count)}</span>}
          {here && <span className="place-tree-now small">{t.now}</span>}
        </span>
        {r.group && open && <ul role="group">{render((r.level + 1) as 2 | 3, r.key)}</ul>}
      </li>
    );
  });
  return (
    <div className="place-tree">
      {filterable && (
        <label className="place-tree-filter">
          <span className="visually-hidden">{t.filter}</span>
          <input type="search" placeholder={t.filter} value={filter} onChange={(e) => setFilter(e.target.value)} aria-controls={`${id}-tree`} />
        </label>
      )}
      <div id={`${id}-tree`}>{rows.length ? <ul role="tree" aria-label={t.label}>{render(1)}</ul> : <p className="small muted" role="status">{t.none}</p>}</div>
    </div>
  );
}
