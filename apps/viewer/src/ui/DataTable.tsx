import { EmptyState } from './EmptyState';
import { useMemo, useState } from 'react';
import { ArrowUpDown, Download } from 'lucide-react';
import type { ListViewSpec } from '../core/module';
import { sparkPath, sparkText } from '../core/unit-spark';
import { format } from './format';
import type { Lang } from '../core/types';
import { guardExport, markCsv, type MarkSource } from '../core/export-mark';
import { TableExport } from './TableExport';
import { parseFlags } from '../adopt/flags';
import type { OutputGateResult } from '@orizont3d/core/licence/output-gate';
import { WithheldNote } from './WithheldNote';

/** `sources`: where the rows come from. With them the CSV carries the source line and the non-commercial /
 * license-not-confirmed mark, and the commercial profile refuses a B / D source with a message; without them the file
 * is as before (the callers pass them one by one). */
interface Props { spec: ListViewSpec; lang: Lang; compact?: boolean; fileName?: string; sources?: MarkSource[]; /** C10b: the one license gate's answer for the layer's sources (path `data`); a withheld source turns the CSV off, said. None = as before. */ gate?: OutputGateResult; /** With spec.skyFromRows: opens the sky of a row's spot. */ onSky?: (lng: number, lat: number) => void }

import { toCsv } from '../core/csv';

import { catalogPair } from '../i18n';
const PAGE = 25;

const T = catalogPair('dataTable');


export function DataTable({ spec, lang, compact, fileName, sources, onSky, gate }: Props) {
  const t = T[lang];
  const [blockedMsg, setBlockedMsg] = useState('');
  // "data shown / all data" with a citation (TableExport), off by default: `?f=export-citare`
  const [cited] = useState(() => { try { return parseFlags(location.search, ['export-citare']).length > 0; } catch { return false; } });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  // A column with no value in any row says nothing; the numbers above already report what is missing.
  const columns = useMemo(() => spec.columns.filter((c, i) => i === 0 || spec.rows.some((r) => r[c.key] !== null && r[c.key] !== undefined)), [spec]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = q ? spec.rows.filter((r) => columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q))) : spec.rows;
    if (sort) {
      const { key, dir } = sort;
      out = [...out].sort((a, b) => {
        const va = a[key]; const vb = b[key];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), lang)) * dir;
      });
    }
    return out;
  }, [spec, columns, query, sort, lang]);
  if (!spec.rows.length) return <EmptyState as="p" title={t.empty} hint={t.move} />;
  const withSky = !!(onSky && spec.skyFromRows);
  const shown = compact ? rows.slice(0, 5) : rows.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.ceil(rows.length / PAGE);
  const held = !!gate && !gate.ok;
  const download = () => {
    if (held) return;
    let csv = toCsv({ ...spec, rows });
    if (sources) {
      const g = guardExport(sources, { lang, kind: 'csv' });
      if (!g.ok) { setBlockedMsg(g.message); return; }
      setBlockedMsg('');
      csv = markCsv(csv, g.mark, { eol: '\n' });
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${fileName ?? 'oras-deschis'}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className={`data-table ${compact ? 'is-compact' : ''}`}>
      {!compact && (
        <div className="table-tools">
          <label className="search">
            <span className="visually-hidden">{t.search}</span>
            <input type="search" value={query} placeholder={t.search} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
          </label>
          {cited && !held ? <TableExport spec={spec} lang={lang} fileName={fileName} sources={sources} shownRows={rows} shownColumns={columns} search={query} />
            : <button type="button" className="chip" onClick={download} disabled={held}><Download size={13} strokeWidth={1.5} aria-hidden="true" /> {t.csv}</button>}
        </div>
      )}
      {blockedMsg && <p role="alert" className="report-missing">{blockedMsg}</p>}
      {!compact && held && <WithheldNote result={gate} lang={lang} />}
      <div className="table-wrap" tabIndex={0} role="region" aria-label={spec.caption[lang]}>
        <table>
          <caption>{spec.caption[lang]}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  {compact ? c.label[lang] : (
                    <button type="button" className="sort-button" onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 }))} title={t.sort}>
                      {c.label[lang]} <ArrowUpDown size={12} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  )}
                </th>
              ))}
              {spec.spark && <th scope="col">{spec.spark.label[lang]}</th>}
              {withSky && <th scope="col">{t.sky}</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                {columns.map((c, i) => {
                  const text = format(r[c.key], c.format, lang);
                  return i === 0 ? <th key={c.key} scope="row">{text}</th> : <td key={c.key}>{text}</td>;
                })}
                {spec.spark && (
                  <td>
                    <svg viewBox="0 0 60 18" width="60" height="18" aria-hidden="true" focusable="false"><path d={sparkPath(spec.spark.byRow[r.id] ?? [], 60, 18)} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                    <span className="visually-hidden">{sparkText(spec.spark.byRow[r.id], spec.spark.labels, lang)}</span>
                  </td>
                )}
                {withSky && (
                  <td>{typeof r.lng === 'number' && typeof r.lat === 'number'
                    ? <button type="button" className="chip" aria-label={`${t.skyOf} ${r.id}`} onClick={() => onSky!(r.lng as number, r.lat as number)}>{t.sky}</button> : null}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!compact && pages > 1 && (
        <div className="table-pager mono">
          <span>{page * PAGE + 1}-{Math.min(rows.length, (page + 1) * PAGE)} {t.of} {rows.length}</span>
          <button type="button" className="chip" disabled={page === 0} onClick={() => setPage(page - 1)}>{t.prev}</button>
          <button type="button" className="chip" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t.next}</button>
        </div>
      )}
      {compact && rows.length > 5 && <p className="mono small">{rows.length} {t.rows}</p>}
    </div>
  );
}
