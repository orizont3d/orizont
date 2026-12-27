// SPDX-License-Identifier: Apache-2.0
// A step's chart in the story's card, as the viewer's own reading panel draws it: the height profile grown to the
// ribbon's head, the trees' stock to the bloom, every other series whole; and its values as a table for a screen reader.
import { useEffect, useState } from 'react';
import type { Series } from '@orizont3d/data/manifest';
import { Chart } from '@orizont3d/viewer/ui/Chart';
import { watchRibbon } from '@orizont3d/viewer/core/ribbon-draw';
import { profileCursor, profileStep } from '@orizont3d/viewer/core/height-profile';
import { onTreeProgress } from '@orizont3d/viewer/core/tree-order';
import { stockCursor } from '@orizont3d/viewer/core/stock';
import type { Lang } from '@orizont3d/viewer/core/types';

export function StepChart({ series, lang, still }: { series: Series; lang: Lang; still: boolean }) {
  return <><Drawn series={series} lang={lang} still={still} /><Table series={series} lang={lang} /></>;
}

function Drawn({ series, lang, still }: { series: Series; lang: Lang; still: boolean }) {
  const [k, setK] = useState<number | null>(null);
  useEffect(() => (series.id === 'mapped_by_year' && !still ? onTreeProgress(setK) : undefined), [series.id, still]);
  const [head, setHead] = useState<number | null>(null);
  useEffect(() => (series.form === 'profile' && !still ? watchRibbon((d) => setHead(d?.k ?? null)) : undefined), [series.form, still]);
  if (series.form === 'profile') return <Chart series={{ ...series, cursor: still ? undefined : profileCursor(profileStep(head), series.values.length) }} lang={lang} />;
  if (series.id === 'built_ha_by_epoch') return <Chart series={{ ...series, form: 'stock', epochs: true }} lang={lang} />;
  if (series.id !== 'mapped_by_year') return <Chart series={series} lang={lang} />;
  return <Chart series={{ ...series, form: 'stock', cursor: k !== null && !still ? stockCursor(k, series.values) : undefined }} lang={lang} />;
}

function Table({ series, lang }: { series: Series; lang: Lang }) {
  const head = { years: { ro: 'An', en: 'Year' }, hours: { ro: 'Oră', en: 'Hour' } }[series.kind as 'years' | 'hours']?.[lang] ?? (lang === 'ro' ? 'Categorie' : 'Category');
  const loc = lang === 'ro' ? 'ro-RO' : 'en-US';
  const f = (v: number | string | null | undefined) => (typeof v === 'number' ? v.toLocaleString(loc, { maximumFractionDigits: 1 }) : v ?? '-');
  const unit = series.unit ? ` (${series.unit})` : '';
  const cols = [{ head: `${series.label[lang]}${unit}`, values: series.values as (number | string | null)[] }];
  return (
    <table className="visually-hidden">
      <caption>{`${lang === 'ro' ? 'Valorile graficului' : 'The chart’s values'}: ${series.label[lang]}`}</caption>
      <thead><tr><th scope="col">{head}</th>{cols.map((c, n) => <th key={n} scope="col">{c.head}</th>)}</tr></thead>
      <tbody>{series.x.map((x, i) => <tr key={i}><th scope="row">{String(x)}</th>{cols.map((c, n) => <td key={n}>{f(c.values[i])}</td>)}</tr>)}</tbody>
    </table>
  );
}
