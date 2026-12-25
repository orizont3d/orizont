// The figures of a point and of its area (core/h3-view.ts), as TEXT: a table per cell with the figure, its source and year, the
// size of the cell and its step (mapped / global / model); a table of the cells round the one picked (the list alternative of the
// hexagons on the map); the credits of the two files, always in view (the ODbL asks for the notice without a click).
// No animation: the hexagons on the map are drawn still, with or without `prefers-reduced-motion`.
import { useId } from 'react';
import type { FigureSection, H3View } from '../core/h3-view';
import { H3_TEXT } from '../core/h3-view';
import type { Lang } from '../core/types';

const HEAD = {
  en: ['Figure', 'Value', 'Source and year', 'Step'],
  ro: ['Cifra', 'Valoarea', 'Sursa și anul', 'Treapta'],
} as const;
const CREDITS = { en: 'Sources of the figures', ro: 'Sursele cifrelor' } as const;
const FULL = { en: 'full credits', ro: 'credite complete' } as const;

function Section({ s, lang }: { s: FigureSection; lang: Lang }) {
  const id = useId();
  const head = HEAD[lang];
  return (
    <div className="h3-section" role="group" aria-labelledby={`${id}-h`}>
      <h4 id={`${id}-h`} className="h3-h">{s.title}</h4>
      <p className="small">{s.cell}</p>
      <div className="h3-scroll" role="region" aria-label={s.title} tabIndex={0}>
        <table className="h3-table">
          <caption className="visually-hidden">{s.title}</caption>
          <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.key} data-known={r.known ? 'yes' : 'no'}>
                <th scope="row">{r.label}</th>
                <td>{r.value}{r.known && r.note ? <small className="h3-note"> {r.note}</small> : null}</td>
                <td>{r.source}{r.year ? `, ${r.year}` : ''}{r.licence ? ` (${r.licence})` : ''}</td>
                <td>{r.tierLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {s.lines.map((l) => <p key={l} className="small h3-line">{l}</p>)}
    </div>
  );
}

export interface H3FiguresProps {
  lang: Lang;
  loading: boolean;
  point: H3View | null;
  area: H3View | null;
  credits: { text: string; url: string | null }[];
}

export function H3Figures({ lang, loading, point, area, credits }: H3FiguresProps) {
  const t = H3_TEXT[lang];
  const id = useId();
  const views = [point, area].filter((v): v is H3View => !!v);
  return (
    <section className="h3-figures" aria-labelledby={`${id}-t`} aria-busy={loading}>
      <h3 id={`${id}-t`} className="loc-sub">{t.title}</h3>
      <p className="small h3-status" role="status" aria-live="polite">{loading ? t.loading : views.map((v) => v.message).filter(Boolean).join(' ')}</p>
      {!loading && views.flatMap((v) => v.sections.map((s) => <Section key={s.id} s={s} lang={lang} />))}
      {!loading && point?.neighbours ? (
        <div className="h3-section">
          <div className="h3-scroll" role="region" aria-label={point.neighbours.caption} tabIndex={0}>
            <table className="h3-table h3-neighbours">
              <caption>{point.neighbours.caption}</caption>
              <thead><tr>{point.neighbours.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {point.neighbours.rows.map((r, i) => (
                  <tr key={i} data-centre={r.centre ? 'yes' : 'no'}>
                    {r.cells.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small">{point.neighbours.note}</p>
        </div>
      ) : null}
      <p className="small h3-credits">
        {CREDITS[lang]}: {credits.map((c, i) => (
          <span key={c.text}>{i ? ' | ' : ''}{c.text}{c.url ? <> (<a href={c.url} rel="noopener noreferrer">{FULL[lang]}</a>)</> : null}</span>
        ))}
      </p>
    </section>
  );
}
