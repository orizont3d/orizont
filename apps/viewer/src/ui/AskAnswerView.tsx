// The answer of one question (ui/ask-run.ts): who gave it, the count, its parts, "How it got it", or the local rule's
// table. Shared by the search's answer (ui/SearchAsk.tsx) and the Ask panel.
import { useMemo } from 'react';
import type { Lang, Place } from '../core/types';
import { sourceDate, sourceDateText, type Manifest } from '@orizont3d/data/manifest';
import type { ListViewSpec } from '../core/module';
import { KINDS, rule } from '../core/ask';
import { marked } from '../core/ask-api';
import { ASK_ACCENT } from '../core/ask-clip';
import { ASK_T, type LocalResult, type Served } from './ask-run';
import { DataTable } from './DataTable';
import { distCell, type ExtAnswer } from '../core/search-extinsa';
import { simpleUiOn } from '../core/ui-simple';
import { geo } from '../core/ask-api';
import type { FeatureCollection } from 'geojson';

const LIST_T = {
  en: { title: 'The places found, nearest first', unnamed: '(no name in OSM)', min: (m: number) => `${m.toLocaleString('en-US', { maximumFractionDigits: 1 })} min on foot`, m: (m: number) => `${m.toLocaleString('en-US')} m`, more: (n: number) => `and ${n.toLocaleString('en-US')} more on the map` },
  ro: { title: 'Locurile găsite, cele mai apropiate primele', unnamed: '(fără nume în OSM)', min: (m: number) => `${m.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} min pe jos`, m: (m: number) => `${m.toLocaleString('ro-RO')} m`, more: (n: number) => `și încă ${n.toLocaleString('ro-RO')} pe hartă` },
};
const LIST_MAX = 50;

/** The simple interface's short replies (study 3.4, L7): one sentence on screen, the technical detail behind "Why?". */
export const BRIEF = {
  en: { failed: 'I could not answer this one. Try: “schools within 10 minutes of the center”.', local: 'A simpler answer for now: the full one is not available.', why: 'Why?' },
  ro: { failed: 'Nu am putut răspunde la asta. Încearcă: „școli la 10 minute de centru”.', local: 'Un răspuns mai simplu deocamdată: cel complet nu e disponibil.', why: 'De ce?' },
};
/** A reply longer than this is said in one sentence, with the rest under "Why?". */
export const BRIEF_MAX = 120;
function Brief({ text, short, why }: { text: string; short: string; why: string }) {
  if (text.length <= BRIEF_MAX) return <p className="small">{text}</p>;
  return <><p className="small">{short}</p><details className="small"><summary>{why}</summary><p className="muted">{text}</p></details></>;
}

/** A list answer as a list (the map's alternative): name or "(no name in OSM)", the street when OSM has it, the minutes
 *  on foot or the metres; the places counted only (walked, else in the circle), nearest first, the first 50. */
export function AskList({ lang, features, walked }: { lang: Lang; features: string | null; walked: boolean }) {
  const t = LIST_T[lang];
  const all = (geo<FeatureCollection>(features)?.features ?? []).filter((f) => (walked ? f.properties?.walk : f.properties?.circle));
  if (!all.length) return null;
  const shown = all.slice(0, LIST_MAX);
  return (
    <div className="small">
      <p className="muted">{t.title}</p>
      <ol className="ask-list">
        {shown.map((f, i) => { const p = f.properties ?? {}; return (
          <li key={`${p.id ?? i}`}>{(p.name as string) || t.unnamed}{p.street ? `, ${p.street as string}` : ''}: {walked && p.min !== null && p.min !== undefined ? t.min(Number(p.min)) : t.m(Number(p.m))}</li>
        ); })}
      </ol>
      {all.length > LIST_MAX && <p className="muted">{t.more(all.length - LIST_MAX)}</p>}
    </div>
  );
}

/** The answer: who gave it, the count, the fragments, "How it got it" (the rule's steps, the query, the sources), or
 *  the local rule's table. `howOpen` opens the details (the film opens it, then closes it). */
export function AskAnswerView({ lang, place, manifest, served, result, localNote, howOpen, showFragments = true }: { lang: Lang; place: Place; manifest: Manifest | null; served: Served | null; result: LocalResult; localNote: boolean; howOpen?: boolean; showFragments?: boolean }) {
  const t = ASK_T[lang];
  const brief = simpleUiOn();
  const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label[lang] ?? k;
  const spec: ListViewSpec | null = useMemo(() => (result && typeof result === 'object' && 'q' in result ? {
    caption: { ro: ASK_T.ro.table, en: ASK_T.en.table },
    columns: [{ key: 'name', label: { ro: ASK_T.ro.name, en: ASK_T.en.name } }, { key: 'kindLabel', label: { ro: ASK_T.ro.kind, en: ASK_T.en.kind } }, { key: 'm', label: { ro: ASK_T.ro.m, en: ASK_T.en.m }, format: 'number' as const }],
    rows: result.hits.map((h) => ({ id: h.id, name: h.name ?? t.unnamed, kindLabel: kindLabel(h.kind), m: h.m })),
  } : null), [result, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const extracted = sourceDateText(sourceDate(manifest?.services, lang), lang) ?? '';   // "OpenStreetMap data of <day>" / "processed <day>", never the run date as the data's
  // the service's marks for a missing part, said in words
  const MISSING: Record<string, Record<Lang, string>> = { 'place?': { en: 'from where?', ro: 'de unde?' }, 'me?': { en: 'from where? (your location, or name a place)', ro: 'de unde? (locația ta, sau numește un loc)' },
    'here?': { en: 'from where? ("here" needs the map)', ro: 'de unde? („aici” cere harta)' }, 'distance?': { en: 'how far?', ro: 'cât de departe?' }, 'what?': { en: 'what to count?', ro: 'ce să număr?' } };
  const unknownText = (u: string[] | null | undefined) => (u ?? []).map((x) => MISSING[x]?.[lang] ?? x).join('; ');
  // One short status, said once the answer has settled (not while it loads, not each
  // paragraph): the count, or the error; the rest is read when the person moves to it.
  const status = result === 'loading' ? '' : served ? (served.a.unknown?.length ? `${t.unknown} ${unknownText(served.a.unknown)}` : `${served.a.count ?? '-'}${(served.a.countCircle !== null || served.a.countWalk !== null) ? ` (${t.counts(served.a.countCircle, served.a.countWalk)})` : ''}`)
    : result && typeof result === 'object' && 'error' in result ? (brief && result.error.length > BRIEF_MAX ? BRIEF[lang].failed : result.error)
    : result && typeof result === 'object' && 'q' in result ? t.result(result.hits.length, result.q.kind.label[lang], result.q.metres, result.q.place[0]) : '';
  return (
    <>
      <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{status}</p>
      <div>
        {result === 'loading' && <p className="small muted">{t.loading}</p>}
        {/* The "simpler answer" note only where the local rule did answer (a table), never beside an error */}
        {localNote && !!result && typeof result === 'object' && 'q' in result && (brief ? <details className="small"><summary>{BRIEF[lang].local} {BRIEF[lang].why}</summary><p className="muted">{t.local}</p></details> : <p className="small muted">{t.local}</p>)}
        {served && !!served.a.unknown?.length && <p className="small">{t.unknown} {unknownText(served.a.unknown)}</p>}
        {/* The count big, the two rules beside it (the walk "estimated"); who answered, the
 walk's notes and the sources go into "How it got it". */}
        {served && !served.a.unknown?.length && served.a.count !== null && (served.a.intent ?? 'count') !== 'nearest' && <p className="ask-big"><strong>{served.a.count ?? '-'}</strong>{(served.a.countCircle !== null || served.a.countWalk !== null) ? <span>{t.counts(served.a.countCircle, served.a.countWalk)}</span> : null}</p>}
        {/* The answer in one sentence (the intent's form; the OSM tag's coverage; "none mapped here", never 0) */}
        {served && !served.a.unknown?.length && served.a.sentence && <p className="small ask-sentence">{served.a.sentence}</p>}
        {served && !served.a.unknown?.length && served.a.intent === 'list' && <AskList lang={lang} features={served.a.features} walked={served.a.countWalk !== null} />}
        {result && typeof result === 'object' && 'error' in result && (brief ? <Brief text={result.error} short={BRIEF[lang].failed} why={BRIEF[lang].why} /> : <p className="small">{result.error}</p>)}
        {result && typeof result === 'object' && 'q' in result && <p className="small"><strong>{t.result(result.hits.length, result.q.kind.label[lang], result.q.metres, result.q.place[0])}</strong></p>}
      </div>
      {showFragments && served && served.a.parsed?.fragments?.length ? (
        <p className="small" aria-label={served.a.question}>
          {marked(served.a.question, served.a.parsed.fragments).map((p, i) => p.role
            ? <mark key={i} style={{ background: ASK_ACCENT, color: '#ffffff', borderRadius: 3, padding: '0 3px' }} title={t.roles[p.role] ?? p.role}>{p.text}<span className="visually-hidden"> ({t.roles[p.role] ?? p.role})</span></mark>
            : <span key={i}>{p.text}</span>)}
        </p>
      ) : null}
      {served && (served.a.steps?.length || served.a.query) ? (
        <details className="small" open={howOpen}>
          <summary>{t.how}</summary>
          <p className="muted">{served.mode === 'live' ? t.live : t.recorded}</p>
          {served.a.steps?.filter((x) => x.rule === 'walk').map((x, i) => <p key={`w${i}`}>{x.detail}</p>)}
          {served.a.sources?.length ? <p className="muted">{served.a.sources.map((s) => `${s.name} (${s.licence})`).join('; ')}</p> : null}
          {served.a.steps?.length ? <ol>{served.a.steps.map((s, i) => <li key={i}><strong>{s.rule}</strong>: {s.detail}</li>)}</ol> : null}
          {served.a.query && <><p className="muted">{t.query}</p><pre style={{ whiteSpace: 'pre-wrap', fontSize: 'max(0.8em, var(--text-floor, 0px))' }}>{served.a.query}</pre></>}
        </details>
      ) : null}
      {result && typeof result === 'object' && 'q' in result && spec && (
        <>
          <p className="small muted">{rule(result.q, lang)}</p>
          <DataTable spec={spec} lang={lang} fileName={`${place.id}-intrebare`} />
          <p className="small muted">{t.source(extracted)}</p>
        </>
      )}
    </>
  );
}

const EXT_T = { en: { table: 'The answer as a list', notes: 'How it got it' }, ro: { table: 'Răspunsul ca listă', notes: 'Cum a fost obținut' } };

export function ExtAnswerView({ a, lang, fileName, onChoice }: { a: ExtAnswer; lang: Lang; fileName: string; onChoice: (question: string) => void }) {
  const spec: ListViewSpec | null = useMemo(() => (a.rows.length ? {
    caption: { ro: EXT_T.ro.table, en: EXT_T.en.table },
    columns: a.columns.map((c, i) => ({ key: `c${i}`, label: { ro: c, en: c } })),
    rows: a.rows.map((r, i) => ({ id: `r${i}`, c0: r.name, c1: r.kind, c2: r.m === null ? r.extra : distCell(r.m, lang), c3: r.m === null ? '' : r.extra })),
  } : null), [a, lang]);
  const isPrice = (n: string) => /^(Price unknown|Preț necunoscut)/.test(n);
  const price = a.notes.filter(isPrice), rest = a.notes.filter((n) => !isPrice(n));
  return (
    <>
      <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{a.title}</p>
      <p className="small ask-sentence"><strong>{a.title}</strong></p>
      {a.choices.length > 0 && (
        <p className="small">
          {a.choices.map((c) => <button key={c.label} type="button" className="chip" style={{ minHeight: 44, marginRight: 6, marginBottom: 6 }} onClick={() => onChoice(c.question)}>{c.label}</button>)}
        </p>
      )}
      {/* the price is part of the answer (said, never hidden); the rest of the notes is one click away */}
      {price.map((n) => <p key={n} className="small">{n}</p>)}
      {rest.length > 0 && (
        <details className="small">
          <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>{EXT_T[lang].notes}</summary>
          {rest.map((n) => <p key={n} className="muted">{n}</p>)}
        </details>
      )}
      {spec && <DataTable spec={spec} lang={lang} fileName={fileName} />}
      {a.sources.length > 0 && <p className="small muted">{a.sources.join(' ')}</p>}
    </>
  );
}
