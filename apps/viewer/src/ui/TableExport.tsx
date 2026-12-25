// The two downloads of a table, as Datawrapper / Our World in Data: "the data shown" (the rows left by the search, sorted as
// on the screen, the columns that hold something) and "all the data" (every row and column), each a CSV that carries the
// mark (sources, stamp, notices) and the citation; and a "Cite" disclosure with the sentence and BibTeX to copy.
// Used by DataTable when `?f=export-citare` is on (off by default: the table keeps its single "Export CSV").
import './TableExport.styles.css';
import { useId, useState } from 'react';
import { Download, Quote } from 'lucide-react';
import { buildMark, citation, citedCsv, guardExport, tableFor, type DataScope, type MarkSource } from '../core/export-mark';
import type { ListViewSpec } from '../core/module';
import type { Lang } from '../core/types';

const T = {
  en: { shown: 'CSV: data shown', all: 'CSV: all data', cite: 'Cite', copy: 'Copy', copied: 'Copied', rows: 'rows', sentence: 'Citation', noSources: 'The sources of this table are not given here, so the file says "Sources: not stated".' },
  ro: { shown: 'CSV: datele afișate', all: 'CSV: toate datele', cite: 'Citare', copy: 'Copiază', copied: 'Copiat', rows: 'rânduri', sentence: 'Citare', noSources: 'Sursele tabelului nu sunt date aici, deci fișierul spune "Surse: nespecificate".' },
} as const;

export interface TableExportProps {
  spec: ListViewSpec; lang: Lang; fileName?: string; sources?: MarkSource[];
  /** What the table shows now: the rows after the search and the sort, the columns that hold something. */
  shownRows: ListViewSpec['rows']; shownColumns: ListViewSpec['columns']; search: string;
  /** Tests give these; the page uses the clock, its own URL and a link click. */
  now?: () => Date; url?: () => string | null; save?: (name: string, text: string) => void;
}

const pageUrl = () => { try { return location.href; } catch { return null; } };
const saveText = (name: string, text: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

export function TableExport({ spec, lang, fileName, sources, shownRows, shownColumns, search, now = () => new Date(), url = pageUrl, save = saveText }: TableExportProps) {
  const t = T[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const same = shownRows.length === spec.rows.length && shownColumns.length === spec.columns.length && !search.trim();
  const cite = (scope: DataScope, mark = buildMark(sources ?? [], { lang })) => citation(mark, { title: spec.caption[lang], url: url(), retrieved: now(), scope, rows: scope === 'shown' ? shownRows.length : spec.rows.length, total: spec.rows.length, search });
  const go = (scope: DataScope) => {
    const g = guardExport(sources ?? [], { lang, kind: 'csv' });
    if (!g.ok) { setMsg(g.message); return; }
    setMsg('');
    const table = tableFor(spec, scope, { rows: shownRows, columns: shownColumns });
    save(`${fileName ?? 'data'}${scope === 'shown' && !same ? '-shown' : ''}.csv`, citedCsv(table, g.mark, cite(scope, g.mark)));
  };
  const c = cite(same ? 'all' : 'shown');
  const copy = async () => { try { await navigator.clipboard.writeText(c.text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the text stays selectable */ } };
  return (
    <>
      {!same && <button type="button" className="chip" onClick={() => go('shown')}><Download size={13} strokeWidth={1.5} aria-hidden="true" /> {t.shown} ({shownRows.length} {t.rows})</button>}
      <button type="button" className="chip" onClick={() => go('all')}><Download size={13} strokeWidth={1.5} aria-hidden="true" /> {t.all} ({spec.rows.length} {t.rows})</button>
      <button type="button" className="chip" aria-expanded={open} aria-controls={`${id}-cite`} onClick={() => setOpen(!open)}><Quote size={13} strokeWidth={1.5} aria-hidden="true" /> {t.cite}</button>
      {open && (
        <div id={`${id}-cite`} className="table-cite" role="region" aria-label={t.sentence}>
          <p className="small">{c.text}</p>
          <pre className="small mono" aria-label="BibTeX">{c.bibtex}</pre>
          {!sources?.length && <p className="small muted">{t.noSources}</p>}
          <button type="button" className="chip" onClick={() => void copy()}>{copied ? t.copied : t.copy}</button>
        </div>
      )}
      {msg && <p role="alert" className="report-missing">{msg}</p>}
    </>
  );
}
