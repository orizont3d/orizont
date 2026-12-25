// The quiz played on the map, not only drawn on the clip. The walking map: the start card, the stops found, the stop
// card ("you are here"), the next-stop sheet, the walk to the next stop with the blue position dot along the walking
// route. The development map: the list of stops and "within walking distance". The walkthrough: the Back / n of N /
// Next pill and the "step inside" window. The scroll story: the results as a table. Shown on the story's quiz steps
// when the clip is not playing (the clip draws its own, ui/draw-quiz.ts). Keyboard reachable, a live region for the
// answer, the window a native modal dialog.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Story, StoryStep } from '../core/stories';
import type { Lang } from '../core/types';
import { kmText, LEG_DRAW, setQuizMap, type QuizFrame, type QuizResults, type QuizRound } from '../core/quiz-clip';
import type { InsideFx } from '../core/step-inside';
import { drawInside } from './draw-inside';
import './QuizTour.styles.css';

import { text } from '../i18n';
type Fx = { quiz?: QuizRound; quizHook?: { of: number }; quizResults?: QuizResults; stepInside?: InsideFx; quizMap?: { stops: [number, number][]; names?: Record<Lang, string>[]; legs?: [number, number][][] } };

const T = {
  en: { start: 'Start the quiz', stops: (n: number) => `${n} STOPS · ONE CITY`, title: 'Cluj-Napoca in 5 stops', found: (a: number, b: number) => `${a} of ${b} found`, back: 'Back', next: 'Next', of: (a: number, b: number) => `${a} of ${b}`,
    which: 'Which place is this?', right: 'Right!', wrong: (n: string) => `Not quite: it is ${n}.`, here: (n: number) => `STOP ${n} · YOU ARE HERE`, nextStop: 'NEXT STOP', riddle: (n: number) => `Riddle ${n}`, about: (m: number) => `about ${m} min`, onFoot: 'on foot', line: 'in a straight line',
    walk: 'Walk to the next stop', near: 'Within walking distance', none: 'none within 800 m', min: (m: number) => `${m} min`, stops2: 'The stops', inside: 'Step inside', close: 'Close', results: 'Your tour', stop: 'Stop', leg: 'Walk', score: (a: number, b: number) => `You got ${a} of ${b}.`, nav: 'Quiz navigation', illus: 'Illustration, not a reconstruction', all: 'All places', tag: 'Interactive walk-through', restart: 'Restart tour' },
  ro: { start: 'Începe quiz-ul', stops: (n: number) => `${n} OPRIRI · UN ORAȘ`, title: 'Cluj-Napoca în 5 opriri', found: (a: number, b: number) => `${a} din ${b} găsite`, back: 'Înapoi', next: 'Înainte', of: (a: number, b: number) => `${a} din ${b}`,
    which: 'Ce loc este acesta?', right: 'Corect!', wrong: (n: string) => `Nu chiar: este ${n}.`, here: (n: number) => `OPRIREA ${n} · EȘTI AICI`, nextStop: 'URMĂTOAREA OPRIRE', riddle: (n: number) => `Ghicitoarea ${n}`, about: (m: number) => `cam ${m} min`, onFoot: 'pe jos', line: 'în linie dreaptă',
    walk: 'Mergi la următoarea oprire', near: 'La câțiva pași', none: 'nimic pe 800 m', min: (m: number) => `${m} min`, stops2: 'Opriri', inside: 'Intră înăuntru', close: 'Închide', results: 'Turul tău', stop: 'Oprire', leg: 'Pe jos', score: (a: number, b: number) => `Ai recunoscut ${a} din ${b}.`, nav: 'Navigarea quiz-ului', illus: 'Ilustrație, nu o reconstrucție', all: 'Toate locurile', tag: 'Plimbare interactivă', restart: 'Reia turul' },
};

/** The development map's category colours (its POI_CATEGORIES), the same as the dots on the map. */
const NEAR_COLOR: Record<string, string> = { transit: '#5d8fc9', school: '#c0662b', park: '#3c9a52', grocery: '#9a5bc4', pharmacy: '#c23b55', library: '#6b6f2a' };

/** The answers given this visit, by round (kept while the page lives; a new visit starts over). */
const answers = new Map<number, number>();

export default function QuizTour({ story, stepIndex, lang, reducedMotion, onStep }: { story: Story; stepIndex: number; lang: Lang; reducedMotion: boolean; onStep: (i: number) => void }) {
  const t = T[lang];
  const step: StoryStep | undefined = story.steps[stepIndex];
  const fx = (step?.fx ?? {}) as Fx;
  const rounds = useMemo(() => story.steps.map((s, i) => ({ i, q: (s.fx as Fx | undefined)?.quiz })).filter((x) => x.q) as { i: number; q: QuizRound }[], [story]);
  const [, bump] = useState(0);
  const live = useRef<HTMLParagraphElement>(null);
  const q = fx.quiz;
  const picked = q ? answers.get(q.round) : undefined;
  const found = rounds.filter((r) => answers.has(r.q.round)).length;
  const right = rounds.filter((r) => answers.get(r.q.round) === r.q.answer).length;
  const names = fx.quizMap?.names ?? (story.steps.find((s) => (s.fx as Fx | undefined)?.quizMap?.names)?.fx as Fx | undefined)?.quizMap?.names;
  const [walking, setWalking] = useState(false);
  const insideRef = useRef<HTMLDialogElement>(null);
  const [insideFx, setInsideFx] = useState<InsideFx | null>(null);

  // the walk to the next stop: the walked line and the blue dot along the route (map/quiz-look.ts), then the next round
  const walk = () => {
    if (!q?.next || walking) return;
    const nextStep = rounds.find((r) => r.q.round === q.round + 1)?.i;
    if (reducedMotion) { if (nextStep !== undefined) onStep(nextStep); return; }
    setWalking(true);
    const t0 = performance.now(), dur = Math.max(LEG_DRAW, (q.walk?.m ?? 300) / 120) * 1000;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      setQuizMap({ kind: 'round', round: q.round, of: q.of, found, revealed: 1, enter: 1, grow: 0, progress: 0, leg: { from: q.at, to: q.next!, k, line: q.walk?.line } } as QuizFrame);
      if (k < 1) requestAnimationFrame(tick);
      else { setWalking(false); setQuizMap(null); if (nextStep !== undefined) onStep(nextStep); }
    };
    requestAnimationFrame(tick);
  };
  useEffect(() => () => setQuizMap(null), []);

  const choose = (k: number) => {
    if (!q || picked !== undefined) return;
    answers.set(q.round, k); bump((n) => n + 1);
    if (live.current) live.current.textContent = k === q.answer ? t.right : t.wrong(q.name?.[lang] ?? q.options[lang][q.answer]);
  };

  const pill = (i: number, of: number) => (
    <nav className="qt-pill" aria-label={t.nav}>
      <button type="button" onClick={() => onStep(stepIndex - 1)} disabled={stepIndex <= 0}>‹ {t.back}</button>
      <output aria-live="polite">{t.of(i, of)}</output>
      <button type="button" onClick={() => onStep(stepIndex + 1)} disabled={stepIndex >= story.steps.length - 1}>{t.next} ›</button>
    </nav>
  );
  const top = (
    <div className="qt-top qt-card" role="status">
      <div><b>{t.title}</b><span>{t.found(found, rounds.length)}</span></div>
      <div className="qt-dots" aria-hidden="true">{rounds.map((r) => <i key={r.q.round} className={answers.has(r.q.round) ? 'on' : ''} />)}</div>
    </div>
  );

  if (fx.quizHook) {
    return (
      <div className="qt">
        <div className="qt-start"><div className="qt-card">
          <p className="qt-eyebrow">{t.stops(fx.quizHook.of)}</p>
          <h2>{t.title}</h2>
          <button type="button" className="qt-btn qt-btn--primary" onClick={() => { answers.clear(); bump((n) => n + 1); if (rounds[0]) onStep(rounds[0].i); }}>{t.start}</button>
        </div></div>
      </div>
    );
  }

  if (q) {
    const shown = picked !== undefined;
    return (
      <div className="qt">
        <header className="qt-tag"><p>{t.tag}</p><h1 className="qt-serif">{shown && q.name ? q.name[lang] : t.title}</h1></header>
        {top}
        {pill(q.round, q.of)}
        <button type="button" className="qt-restart" onClick={() => { answers.clear(); bump((n) => n + 1); if (rounds[0]) onStep(rounds[0].i); }}>{t.restart}</button>
        {insideFx && <InsideDialog key={insideFx.scene} fx={insideFx} lang={lang} reducedMotion={reducedMotion} dialog={insideRef} label={t.inside} close={t.close} />}
        {names && (
          <nav className="qt-list qt-card" aria-label={t.stops2}>
            <ol>{rounds.map((r, k) => {
              const done = answers.has(r.q.round), here = r.q.round === q.round;
              return <li key={r.q.round}><button type="button" aria-current={here ? 'step' : undefined} onClick={() => onStep(r.i)}>
                <span className={`qt-num ${here ? 'coral' : done ? 'sea' : ''}`} aria-hidden="true">{k + 1}</span>{done ? names[k]?.[lang] : t.riddle(k + 1)}</button></li>;
            })}</ol>
          </nav>
        )}
        <div className="qt-options">
          <fieldset>
            <legend>{t.which}</legend>
            {q.options[lang].map((o, k) => {
              const cls = shown ? (k === q.answer ? 'is-right' : k === picked ? 'is-wrong' : '') : '';
              return <button key={o} type="button" className={`qt-btn ${cls}`} aria-pressed={picked === k} disabled={shown && k !== picked && k !== q.answer} onClick={() => choose(k)}>
                <span className="k" aria-hidden="true">{String.fromCharCode(65 + k)}</span>{o}{shown && k === q.answer ? ' ✓' : ''}</button>;
            })}
          </fieldset>
          <p ref={live} className="qt-feedback qt-card" aria-live="assertive" hidden={!shown} />
        </div>
        {shown && (
          <div className="qt-side">
            <section className="qt-card qt-stop qt-wt" aria-label={q.name?.[lang]}>
              <div style={{ flex: 1 }}>
                {q.inside && <Thumb fx={q.inside} lang={lang} />}
                <p className="qt-kicker">{q.inside ? q.inside.kicker[lang] : t.here(q.round)}</p>
                <p className="qt-eyebrow">{t.here(q.round)}</p>
                <h3 className="qt-serif">{q.name?.[lang]}</h3>
                <p>{q.text?.[lang]}</p>
                {q.inside && <button type="button" className="qt-btn qt-btn--terra" onClick={() => { setInsideFx(q.inside!); insideRef.current?.showModal(); }}>{t.inside}</button>}
                <button type="button" className="qt-link" onClick={() => document.querySelector<HTMLButtonElement>('.qt-list button')?.focus()}>{t.all}</button>
                {q.nearby && <ul className="qt-near"><li className="h">{t.near}</li>{q.nearby.map((r) => (
                  <li key={r.kind}><span><i aria-hidden="true" style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', marginRight: 6, background: NEAR_COLOR[r.kind] ?? '#5d8fc9' }} />{r.label[lang]}{r.name ? ` · ${r.name}` : ''}</span><b>{r.min == null ? t.none : t.min(r.min)}</b></li>))}</ul>}
              </div>
            </section>
            {q.next && (
              <section className="qt-card" aria-label={t.nextStop}>
                <div className="qt-next">
                  <span className="qt-num coral" aria-hidden="true">{q.round + 1}</span>
                  <div><p className="qt-eyebrow">{t.nextStop}</p><b>{t.riddle(q.round + 1)}</b></div>
                  <div className="d">{q.walk ? (q.walk.m < 1000 ? `${q.walk.m} m` : kmText(q.walk.m / 1000, lang)) : ''}<small>{q.walk ? `${t.about(q.walk.min)}, ${t.onFoot}` : t.line}</small></div>
                </div>
                <button type="button" className="qt-btn qt-btn--primary" style={{ marginTop: 10 }} onClick={walk} disabled={walking} aria-busy={walking}>{t.walk}</button>
              </section>
            )}
          </div>
        )}
      </div>
    );
  }

  if (fx.stepInside) return <Inside fx={fx.stepInside} lang={lang} reducedMotion={reducedMotion} dialog={insideRef} label={t.inside} close={t.close} />;


  if (fx.quizResults) {
    const r = fx.quizResults, legs = r.legsM ?? [];
    const max = Math.max(1, ...legs);
    return (
      <div className="qt">
        {top}
        <section className="qt-results qt-card">
          <p className="qt-eyebrow" aria-live="polite">{t.score(right, rounds.length)}</p>
          <table>
            <caption>{t.results}</caption>
            <thead><tr><th scope="col">{t.stop}</th><th scope="col">{t.leg}</th><th scope="col" className="n">m</th></tr></thead>
            <tbody>{r.stops.map((s, i) => (
              <tr key={i}><th scope="row">{i + 1}. {s.name[lang]}</th>
                <td>{i > 0 ? <span className="qt-bar" style={{ width: `${(100 * legs[i - 1]) / max}%` }} aria-hidden="true" /> : null}</td>
                <td className="n">{i > 0 ? legs[i - 1] : ''}</td></tr>))}</tbody>
            {legs.length > 0 && <tfoot><tr><th scope="row">{text(lang, 'story.totalOnFoot')}</th><td /><td className="n">{legs.reduce((a, b) => a + b, 0)}</td></tr></tfoot>}
          </table>
        </section>
      </div>
    );
  }
  return null;
}

/** The walkthrough's panel picture: the stop's painted scene, still. */
function Thumb({ fx, lang }: { fx: InsideFx; lang: Lang }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = c.current?.getContext('2d'); if (g && c.current) drawInside(g, c.current.width, c.current.height, '16x9', { alpha: 1, view: 0, viewK: 0, t: 0, title: '', kicker: '', labels: [], caption: '', scene: fx.scene }, lang, false, true); }, [fx, lang]);
  return <canvas ref={c} width={640} height={300} className="qt-thumb" aria-hidden="true" />;
}

/** The walkthrough's "step inside" on the arrival step: a button, then the window. */
function Inside(p: { fx: InsideFx; lang: Lang; reducedMotion: boolean; dialog: React.RefObject<HTMLDialogElement | null>; label: string; close: string }) {
  return (
    <div className="qt">
      <button type="button" className="qt-btn qt-btn--terra" style={{ position: 'fixed', zIndex: 12, top: 'calc(var(--hud-height, 64px) + 12px)', left: '50%', transform: 'translateX(-50%)', width: 'auto' }} onClick={() => p.dialog.current?.showModal()}>{p.label}</button>
      <InsideDialog {...p} />
    </div>
  );
}

/** The walkthrough's window: the painted scene and its three views, a native modal dialog (Esc closes, focus kept in). */
function InsideDialog({ fx, lang, reducedMotion, dialog, label, close }: { fx: InsideFx; lang: Lang; reducedMotion: boolean; dialog: React.RefObject<HTMLDialogElement | null>; label: string; close: string }) {
  const [view, setView] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const paint = (now: number) => {
      const c = canvas.current, g = c?.getContext('2d');
      if (c && g && dialog.current?.open) {
        const t = reducedMotion ? 0 : (now - t0) / 1000;
        drawInside(g, c.width, c.height, '16x9', { alpha: 1, view, viewK: 0, t, title: fx.title[lang], kicker: fx.kicker[lang], labels: fx.views.map((v) => v.label[lang]), caption: fx.views[view].caption[lang], scene: fx.scene }, lang, false);
      }
      if (!reducedMotion) raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [view, fx, lang, reducedMotion, dialog]);
  return (
    <div className="qt">
      <dialog ref={dialog} className="qt-inside qt" aria-label={fx.title[lang]}>
        <canvas ref={canvas} width={1920} height={1080} role="img" aria-label={`${fx.title[lang]}: ${fx.views[view].caption[lang]}`} />
        <button type="button" className="close" onClick={() => dialog.current?.close()}>{close}</button>
        <div className="bar" role="group" aria-label={label}>{fx.views.map((v, i) => <button key={i} type="button" aria-pressed={view === i} onClick={() => setView(i)}>{v.label[lang]}</button>)}</div>
      </dialog>
    </div>
  );
}
