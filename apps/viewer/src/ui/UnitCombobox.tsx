// The unit picker of the regional analysis page: an APG combobox with list autocomplete (WAI-ARIA Authoring Practices,
// "Combobox", the list-autocomplete pattern). Type two letters: the listbox opens with the matching units (at most 12,
// the count of all matches said); Down / Up move the active option (aria-activedescendant, the focus stays in the
// input), Enter picks it, Escape closes the list (a second Escape clears the text), Alt+Down opens it, a click picks.
// The match ignores diacritics ("Bistrita" finds "Bistrița"); a unit already picked is not offered again.
import { useId, useState, type KeyboardEvent } from 'react';

type L = 'ro' | 'en';
export interface Option { code: string; name: string; hint?: string }
const T = {
  ro: { label: 'Caută o unitate', results: (n: number, shown: number) => (n === 0 ? 'Nicio unitate găsită.' : n > shown ? `${n} unități găsite, primele ${shown} în listă.` : `${n} ${n === 1 ? 'unitate găsită' : 'unități găsite'}.`) },
  en: { label: 'Find a unit', results: (n: number, shown: number) => (n === 0 ? 'No unit found.' : n > shown ? `${n} units found, the first ${shown} listed.` : `${n} ${n === 1 ? 'unit' : 'units'} found.`) },
};
const MAX = 12;
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function matches(options: Option[], query: string, exclude: string[]): Option[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const skip = new Set(exclude);
  const hit = options.filter((o) => !skip.has(o.code) && fold(o.name).includes(q));
  // names that start with the text first, then the rest, each alphabetically
  return hit.sort((a, b) => Number(!fold(a.name).startsWith(q)) - Number(!fold(b.name).startsWith(q)) || a.name.localeCompare(b.name, 'ro'));
}

export function UnitCombobox({ options, exclude, onPick, lang }: { options: Option[]; exclude: string[]; onPick: (code: string) => void; lang: L }) {
  const t = T[lang];
  const id = useId().replace(/:/g, '');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const all = matches(options, query, exclude);
  const shown = all.slice(0, MAX);
  const expanded = open && shown.length > 0;
  const pick = (o: Option) => { onPick(o.code); setQuery(''); setOpen(false); setActive(-1); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!expanded) { setOpen(true); setActive(e.altKey ? -1 : 0); return; }
      setActive((a) => (a + 1) % shown.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!expanded) { setOpen(true); setActive(shown.length - 1); return; }
      setActive((a) => (a <= 0 ? shown.length - 1 : a - 1));
    } else if (e.key === 'Enter') {
      if (expanded && active >= 0) { e.preventDefault(); pick(shown[active]); }
    } else if (e.key === 'Escape') {
      if (expanded) { e.preventDefault(); setOpen(false); setActive(-1); } else if (query) { e.preventDefault(); setQuery(''); }
    }
  };
  return (
    <div className="ra-combo">
      <label htmlFor={`${id}-in`} className="ra-small">{t.label}</label>{' '}
      <input
        id={`${id}-in`} type="text" role="combobox" autoComplete="off" value={query}
        aria-autocomplete="list" aria-expanded={expanded} aria-controls={`${id}-lb`}
        aria-activedescendant={expanded && active >= 0 ? `${id}-o${active}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={onKey} onBlur={() => setOpen(false)}
      />
      <ul id={`${id}-lb`} role="listbox" aria-label={t.label} className="ra-listbox" hidden={!expanded}>
        {expanded && shown.map((o, k) => (
          <li key={o.code} id={`${id}-o${k}`} role="option" aria-selected={k === active} className={k === active ? 'is-active' : ''}
            onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
            {o.name}{o.hint ? <span className="ra-small"> ({o.hint})</span> : null}
          </li>
        ))}
      </ul>
      <p className="ra-sr" role="status" aria-live="polite">{query.trim().length >= 2 ? t.results(all.length, shown.length) : ''}</p>
    </div>
  );
}
