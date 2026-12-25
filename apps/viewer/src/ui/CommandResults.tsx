// Cmd+K also finds commands: under the search field, the catalog's commands the viewer can run and one "Open
// effect" per matching Tune family (core/fx-commands.ts searchCommands). It reads what is typed in the panel's
// field (the field is PlaceSearch's own combobox; this list does not change it) and shows at most eight buttons in
// a labeled group; nothing while the field is empty.
import { useEffect, useId, useState } from 'react';
import { searchCommands } from '../core/fx-commands';
import { FX_FAMILIES } from '../core/fx-families';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('commandResults');

export function CommandResults({ lang, runners, openEffect, onDone }: { lang: Lang; runners: Record<string, () => void>; openEffect: (familyId: string) => void; onDone: () => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  useEffect(() => {
    const on = (e: Event) => {
      const el = e.target as HTMLInputElement | null;
      if (el?.closest?.('.search-panel-field')) setQ(el.value ?? '');
    };
    document.addEventListener('input', on, true);
    return () => document.removeEventListener('input', on, true);
  }, []);
  const found = searchCommands(q, { lang, families: FX_FAMILIES, runners, openEffect });
  if (!found.length) return null;
  return (
    <section className="command-results" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="small muted" style={{ margin: '8px 0 4px' }}>{T[lang].title}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {found.map((c) => (
          <li key={c.id}>
            <button type="button" className="text-button" style={{ minHeight: 32, textAlign: 'left', width: '100%' }} title={c.description} onClick={() => { c.run(); onDone(); }}>{c.label}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
