// Ctrl K finds the tools too (study 3.3, heuristic 7: a fast way for those who come back): under the one search field,
// every tool of the Tools menu whose name or words (EN and RO, core/tool-menu.ts) match what is typed, plus Measure and
// the tour. It reads the panel's field as CommandResults does (the field stays PlaceSearch's own combobox).
import { useEffect, useId, useState } from 'react';
import { toolMatches } from '../core/tool-menu';
import { openPanel, requestTour } from '../core/ui-simple';
import { menuTools } from './SimpleTools';
import { toolList, type ToolProps } from './ToolColumn';

import { catalogPair } from '../i18n';
const T = catalogPair('toolCommands');

export interface FoundTool { id: string; label: string; run: () => void }

/** The tools matching `q`, at most `max`. */
export function findTools(q: string, props: ToolProps, max = 8): FoundTool[] {
  const t = T[props.lang];
  const groups = menuTools(toolList(props));
  const all: FoundTool[] = [
    ...Object.values(groups).flat().map((d) => ({ id: d.id, label: d.label, run: d.onClick })),
    { id: 'measure', label: t.measure, run: () => openPanel('analyses') },
    { id: 'tour', label: t.tour, run: requestTour },
  ];
  return all.filter((x) => toolMatches(q, x.id, x.label)).slice(0, max);
}

export function ToolCommands({ tools, onDone }: { tools: ToolProps; onDone: () => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  useEffect(() => {
    const on = (e: Event) => { const el = e.target as HTMLInputElement | null; if (el?.closest?.('.search-panel-field')) setQ(el.value ?? ''); };
    document.addEventListener('input', on, true);
    return () => document.removeEventListener('input', on, true);
  }, []);
  const found = findTools(q, tools);
  if (!found.length) return null;
  return (
    <section className="command-results" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} className="small muted" style={{ margin: '8px 0 4px' }}>{T[tools.lang].title}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
        {found.map((c) => (
          <li key={c.id}><button type="button" className="text-button" style={{ minHeight: 44, textAlign: 'left', width: '100%' }} onClick={() => { onDone(); c.run(); }}>{c.label}</button></li>
        ))}
      </ul>
    </section>
  );
}
