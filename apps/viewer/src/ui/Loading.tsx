// Loading as a list of systems: Buildings READY / Trees 42% / Mobility QUEUED, not a spinner.
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
export type LoadStatus = 'ready' | 'loading' | 'queued';
export interface LoadItem { id: string; label: string; status: LoadStatus }

const T = catalogPair('loading');

export function Loading({ items, lang }: { items: LoadItem[]; lang: Lang }) {
  const t = T[lang];
  if (!items.length || items.every((i) => i.status === 'ready')) return null;
  return (
    <div className="panel loading" role="status" aria-live="polite">
      <span className="eyebrow">{t.title}</span>
      <ul className="mono">
        {items.map((i) => <li key={i.id} className={`is-${i.status}`}><span>{i.label}</span><span>{t[i.status]}</span></li>)}
      </ul>
    </div>
  );
}
