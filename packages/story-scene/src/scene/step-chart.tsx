// SPDX-License-Identifier: Apache-2.0
// The values of a step's chart as a table, for a screen reader: the chart itself is the Video's, drawn into the card by
// the scene (story-overlay.ts).
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '@orizont3d/viewer/core/types';

export function StepChart({ series, lang }: { series: Series; lang: Lang }) {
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
