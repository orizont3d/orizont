// The city year by year: over a continuous year slider, the buildings in view counted by decade (a bar per decade,
// the decades before the slider's year lit, the rest dim), the eras as buttons that jump to their first year, and
// how many buildings have no year (shown grey, always, never given one). Dragging moves the reveal's year alone:
// one uniform in the shader, no layer is rebuilt. Keyboard: the slider's arrows (1 year), Page Up / Down (10
// years), Home / End.
import type { Decades } from '../core/year-scrub';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
interface Props { d: Decades; year: number | null; eras?: number[]; lang: Lang; onYear: (y: number | null) => void }

const T = catalogPair('yearScrubber');

export function YearScrubber({ d, year, eras, lang, onYear }: Props) {
  const t = T[lang];
  const shown = year ?? d.max;
  const bars = d.bins.length;
  const fmt = (n: number) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB');
  const built = d.bins.filter((b) => b.decade + 9 < shown).reduce((a, b) => a + b.count, 0) + (d.bins.find((b) => shown >= b.decade && shown < b.decade + 10)?.count ?? 0);
  return (
    <div className="year-scrub">
      <svg className="year-bars" viewBox={`0 0 ${bars} 20`} preserveAspectRatio="none" role="img" aria-label={`${t.bars}: ${d.bins.filter((b) => b.count).map((b) => `${b.decade}: ${b.count}`).join(', ')}`}>
        {d.bins.map((b, i) => {
          const hgt = d.peak ? Math.max(b.count ? 0.8 : 0, (20 * b.count) / d.peak) : 0;
          return <rect key={b.decade} x={i + 0.1} y={20 - hgt} width={0.8} height={hgt} className={b.decade <= shown ? 'is-built' : ''} />;
        })}
      </svg>
      <input type="range" min={Math.floor(d.min)} max={d.max} step={1} value={Math.round(shown)} aria-label={t.year}
        aria-valuetext={year === null ? t.all : String(Math.round(year))} onChange={(e) => onYear(Number(e.target.value))} />
      <div className="time-scale mono"><span>{Math.floor(d.min)}</span><span>{year === null ? t.all : Math.round(year)}</span><span>{d.max}</span></div>
      {eras && eras.length > 1 && (
        <div className="moment-row" role="group" aria-label={t.era}>
          {eras.map((e) => { const y = Math.max(Math.floor(d.min), e); return <button key={e} type="button" className="chip" onClick={() => onYear(y)}>{e <= d.min ? `< ${eras[1]}` : `${e}+`}</button>; })}
          <button type="button" className="chip" onClick={() => onYear(null)}>{t.reset}</button>
        </div>
      )}
      <p className="small mono">{fmt(built)} / {fmt(d.bins.reduce((a, b) => a + b.count, 0))} · {fmt(d.unknown)} {t.unknown}</p>
    </div>
  );
}
