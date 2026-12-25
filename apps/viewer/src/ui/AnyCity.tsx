// "Any city": an empty screen with one button. A unit picked from the list composes the neighbours study from its
// precomputed file (core/any-city.ts): the unit, its neighbours lit from the shared border, the borders by length, the
// neighbours' cards, the change 2011-2021. All five layers are drawn at once from the data (no map, no computation in
// the browser); the animation only stages them. The time from the click on a unit to the last layer drawn is measured
// with performance.now and shown only when it was measured.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { composeStudy, fmt, indexPath, measured, people, searchUnits, studyPath, type IndexRow, type Step, type Timing, type UatStudy } from '../core/any-city';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('anyCity');

const getJson = async <X,>(path: string): Promise<X> => {
  const r = await fetch(dataUrl(path));
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<X>;
};

export function AnyCity({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [rows, setRows] = useState<IndexRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [study, setStudy] = useState<UatStudy | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [timing, setTiming] = useState<Timing | null>(null);
  const clicked = useRef<number | null>(null);
  const drawn = useRef<number | null>(null);

  // The index (the unit list) is fetched when the button is pressed, not before.
  useEffect(() => {
    if (open && !rows) getJson<IndexRow[]>(indexPath()).then(setRows).catch(() => setState('failed'));
  }, [open, rows]);

  const pick = (r: IndexRow) => {
    clicked.current = performance.now(); drawn.current = null;
    setTiming(null); setState('loading');
    getJson<UatStudy>(studyPath(r.s)).then((d) => { setStudy(d); setState('idle'); setOpen(false); }).catch(() => setState('failed'));
  };
  const steps = useMemo(() => (study ? composeStudy(study) : []), [study]);
  // The last layer is on screen when the commit after the study's arrival is done and a frame has been painted.
  useLayoutEffect(() => {
    if (!study) return;
    const id = requestAnimationFrame(() => { drawn.current = performance.now(); setTiming(measured(clicked.current, drawn.current, steps.length)); });
    return () => cancelAnimationFrame(id);
  }, [study, steps.length]);
  useEffect(() => { if (timing) console.info(`any-city: ${timing.ms} ms from the click to the last of ${timing.steps} layers`); }, [timing]);

  const shown = useMemo(() => searchUnits(rows ?? [], query, 12), [rows, query]);
  return (
    <main className="any-city" lang={lang}>
      <h1>{t.title}</h1>
      {!open && <button type="button" className="chip any-go" onClick={() => setOpen(true)}>{study ? t.again : t.go}</button>}
      {open && (
        <div className="any-pick">
          <label>{t.search}<input type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          {!rows && state !== 'failed' && <p>{t.loading}</p>}
          {rows && shown.length === 0 && <p>{t.none}</p>}
          <ul>{shown.map((r) => <li key={r.s}><button type="button" onClick={() => pick(r)}>{r.name}<small> · {r.county}{r.pop_2021 !== null ? ` · ${people(r.pop_2021, lang)}` : ''}</small></button></li>)}</ul>
        </div>
      )}
      {state === 'loading' && <p role="status">{t.loading}</p>}
      {state === 'failed' && <p role="alert">{t.failed}</p>}
      {study && steps.map((s) => <StepView key={s.kind} step={s} study={study} lang={lang} />)}
      {study && <footer className="any-foot">
        {timing && <p className="mono" role="status">{t.composed} {timing.ms} {t.ms}</p>}
        <p>{t.model}</p><p>{t.built}</p><p>{t.sources}</p>
      </footer>}
    </main>
  );
}

export function StepView({ step, study, lang }: { step: Step; study: UatStudy; lang: Lang }) {
  const t = T[lang];
  if (step.kind === 'select') {
    const u = step.unit;
    return (
      <section className="any-step" aria-label={t.unit}>
        <h2>{u.name}</h2>
        <p className="any-sub">{u.county} · {u.level}</p>
        <dl className="any-facts">
          <div><dt>{t.residents}</dt><dd>{people(u.pop_2021, lang) ?? t.missing}</dd></div>
          <div><dt>{t.change}</dt><dd>{u.change_pct === null ? t.missing : `${u.change_pct > 0 ? '+' : ''}${fmt(u.change_pct, lang, 1)} %`}</dd></div>
          <div><dt>{t.density}</dt><dd>{fmt(u.density, lang) ?? t.missing}</dd></div>
          <div><dt>{t.perimeter}</dt><dd>{fmt(step.perimeter_km, lang, 1)} {t.km}</dd></div>
          <div><dt>{t.neighbours}</dt><dd>{step.neighbours}</dd></div>
          {u.degurba && <div><dt>DEGURBA</dt><dd>{t.urban[u.degurba.class]}</dd></div>}
          {study.gates && <div><dt>{t.gates}</dt><dd>{study.gates.DN + study.gates.DJ + study.gates.street}</dd></div>}
        </dl>
      </section>
    );
  }
  if (step.kind === 'lit') {
    return (
      <section className="any-step" aria-label={t.sLit}>
        <h2>{t.sLit}</h2>
        <ul className="any-lit">
          {step.cells.map((c) => (
            <li key={c.siruta} style={{ ['--i' as string]: c.order }}>
              <svg viewBox="-4 -4 108 108" role="img" aria-label={c.name}>
                <defs><clipPath id={`clip-${c.siruta}`}><path d={c.shape} /></clipPath></defs>
                <path className="any-shape" d={c.shape} />
                {c.border && <path className="any-glow" d={c.border} clipPath={`url(#clip-${c.siruta})`} />}
                {c.border && <path className="any-edge" d={c.border} />}
              </svg>
              <span>{c.name}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (step.kind === 'borders') {
    const max = Math.max(...step.rows.map((r) => r.km), 0.001);
    return (
      <section className="any-step" aria-label={t.sBorders}>
        <h2>{t.sBorders}</h2>
        <ol className="any-bars">
          {step.rows.map((r) => <li key={r.siruta}><span>{r.name}</span><i style={{ width: `${(100 * r.km) / max}%` }} /><b className="mono">{fmt(r.km, lang, 1)} {t.km}{r.pct !== null ? ` · ${fmt(r.pct, lang, 1)} % ${t.share}` : ''}</b></li>)}
        </ol>
      </section>
    );
  }
  if (step.kind === 'cards') {
    return (
      <section className="any-step" aria-label={t.sCards}>
        <h2>{t.sCards}</h2>
        <ul className="any-cards">
          {step.cards.map((c) => (
            <li key={c.siruta}>
              <h3>{c.name}</h3>
              <p>{people(c.pop_2021, lang) ?? t.missing} {t.residents}</p>
              <p>{c.change_pct === null ? t.noCount : `${c.change_pct > 0 ? '+' : ''}${fmt(c.change_pct, lang, 1)} %`}</p>
              <p>{fmt(c.density, lang) ?? t.missing} {t.density}{c.degurba ? ` · ${t.urban[c.degurba.class]}` : ''}</p>
              {c.gates && <p>{t.gates}: {c.gates.DN} {t.dn}, {c.gates.DJ} {t.dj}, {c.gates.street} {t.street}</p>}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  const lo = Math.min(100, ...step.rows.map((r) => r.to ?? 100), step.city.to ?? 100), hi = Math.max(100, ...step.rows.map((r) => r.to ?? 100), step.city.to ?? 100);
  const pos = (v: number) => (hi === lo ? 50 : (100 * (v - lo)) / (hi - lo));
  return (
    <section className="any-step" aria-label={t.sChange}>
      <h2>{t.sChange}</h2>
      <ol className="any-slope">
        {[{ siruta: study.siruta, name: step.city.name, to: step.city.to, own: true }, ...step.rows.map((r) => ({ ...r, own: false }))].map((r) => (
          <li key={r.siruta} className={r.own ? 'is-own' : undefined}>
            <span>{r.name}</span>
            <span className="any-track">{r.to !== null && <><i style={{ left: `${pos(100)}%` }} className="any-base" /><i style={{ left: `${pos(r.to)}%` }} className="any-now" /></>}</span>
            <b className="mono">{r.to === null ? t.missing : r.to}</b>
          </li>
        ))}
      </ol>
      {step.missing.length > 0 && <p className="any-sub">{t.noCount}: {step.missing.join(', ')}</p>}
    </section>
  );
}
