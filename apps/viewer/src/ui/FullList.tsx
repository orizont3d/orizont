// The module's full list: every object of its source, drawn on the map or not, as one table with CSV. Loaded
// once per file; a failed load says so (no table), nothing is guessed.
import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import type { OdModule } from '../core/module';
import { fullListSpec, fullListUrl } from '../core/full-list';
import type { Lang } from '../core/types';
import { DataTable } from './DataTable';

import { text } from '../i18n';
const cache = new Map<string, Promise<Record<string, string | number | boolean | null>[] | null>>();
const load = (url: string) => {
  if (!cache.has(url)) cache.set(url, fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (!d) cache.delete(url); return d; }));
  return cache.get(url)!;
};

export function FullList({ mod, sourceUrl, lang, fileName }: { mod: OdModule; sourceUrl: string; lang: Lang; fileName: string }) {
  const url = mod.fullList ? fullListUrl(sourceUrl, mod.fullList.file) : '';
  const [state, setState] = useState<{ url: string; items: Record<string, string | number | boolean | null>[] | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    void load(url).then((items) => { if (alive) setState({ url, items }); });
    return () => { alive = false; };
  }, [url]);
  if (!mod.fullList || state?.url !== url) return null;
  if (!state.items) return <p className="small muted" role="status">{text(lang, 'map.theFullListDidNot')}</p>;
  const spec = fullListSpec(mod, state.items, lang)!;
  return (
    <>
      <span className="eyebrow">{mod.fullList.caption[lang]} ({state.items.length})</span>
      <DataTable spec={spec} lang={lang} fileName={fileName} />
    </>
  );
}
