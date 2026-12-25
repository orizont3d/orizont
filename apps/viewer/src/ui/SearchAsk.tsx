// The answer to a question typed in the app's search, under the search. The question's parts become controls (the
// place, what to count, on foot or in a circle, how far: a slider by the minute), each change rewrites the question
// in the field and asks again (live, else the recorded answer, else the local rule: ui/ask-run.tsx); an unknown
// part is asked back with the closest names, never guessed; the answer stays on the map until a new question, "How
// it got it" one click away. Loaded only when a question is asked (the entry's budget).
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { fold } from '../core/ask';
import type { Map as MLMap } from 'maplibre-gl';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Entry } from '../core/ask';
import { marked } from '../core/ask-api';
import { ALL_KINDS, closest, compose, controlsOf, valueText, type Controls } from '../core/search-ask';
import { ASK_T, useAskRun } from './ask-run';
import { AskAnswerView, ExtAnswerView } from './AskAnswerView';
import type { Underline } from './PlaceSearch';

interface Props {
  map: MLMap; place: Place; lang: Lang; manifest: Manifest | null; color: string;
  question: string; gazetteer: Entry[] | null;
  /** Bumped by the search when the same question is asked again (a retry). */
  ask?: number;
  /** The field shows the question as the service read it (so its underline lines up). */
  onText?: (q: string) => void;
  /** The controls rewrote the question (the field shows it, the answer follows). */
  onQuestion: (q: string) => void;
  onUnderline: (u: Underline | null) => void;
  onClear: () => void;
  /** The film (?film=ask): recorded answers only, "How it got it" opened for a moment. */
  film?: boolean;
}

const T = {
  ro: { useMe: 'Folosește locația mea', meWhy: 'Locația rămâne în pagină și pleacă doar cu această întrebare.', meDenied: 'Locația nu e disponibilă (permisiunea a fost refuzată sau lipsește). Numește un loc.', method: 'Metodă', panel: 'Răspuns', place: 'Loc', what: 'Ce număr', how: 'Cât de departe', walk: 'Izocrona pe jos', circle: 'Linie dreaptă', minutes: 'minute', metres: 'm', hide: 'Restrânge', show: 'Arată răspunsul', clear: 'Șterge răspunsul de pe hartă', mean: 'Te referi la', place404: (h: string) => `"${h}" nu e în gazetteer.` },
  en: { useMe: 'Use my location', meWhy: 'Your location stays in the page and goes only with this question.', meDenied: 'Your location is not available (permission denied or missing). Name a place instead.', method: 'Method', panel: 'The answer', place: 'Place', what: 'What to count', how: 'How far', walk: 'Walking isochrone', circle: 'Straight line', minutes: 'minutes', metres: 'm', hide: 'Collapse', show: 'Show the answer', clear: 'Clear the answer from the map', mean: 'Did you mean', place404: (h: string) => `"${h}" is not in the gazetteer.` },
};

export function SearchAsk({ map, place, lang, manifest, color, question, gazetteer, ask: nonce = 0, onQuestion, onUnderline, onText, onClear, film = false }: Props) {
  const t = T[lang];
  const uid = useId();
  const ask = useAskRun({ map, place, lang, manifest, color, recordedOnly: film, gazetteer });
  // Collapsed for one question: a new question opens the answer again.
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const open = closedFor !== question;
  // The person's location, asked from the browser only when they press the button; kept in the page.
  const [me, setMe] = useState<{ lon: number; lat: number } | null>(null);
  const [meErr, setMeErr] = useState(false);
  useEffect(() => { void ask.run(question, me); }, [question, nonce, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const askMe = () => {
    setMeErr(false);
    if (!('geolocation' in navigator)) { setMeErr(true); return; }
    navigator.geolocation.getCurrentPosition((pos) => setMe({ lon: pos.coords.longitude, lat: pos.coords.latitude }), () => setMeErr(true), { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  };
  const needsMe = !!ask.served?.a.unknown?.includes('me?');
  const served = ask.served;
  // The parts underlined in the field while it holds this question.
  useEffect(() => {
    const fr = served?.a.parsed?.fragments;
    onUnderline(served && fr?.length ? { question: served.a.question, parts: marked(served.a.question, fr) } : null);
    // the service may echo the question normalised: the field shows its text, so the underline lines up
    if (served && served.a.question !== question) onText?.(served.a.question);
  }, [served]); // eslint-disable-line react-hooks/exhaustive-deps
  // The film opens "How it got it" for two seconds, then folds it; the app leaves it to the person.
  const [folded, setFolded] = useState<typeof served>(null);
  const howOpen = film ? !!served && folded !== served : undefined;
  useEffect(() => {
    if (!film || !served) return;
    const id = window.setTimeout(() => setFolded(served), 2000);
    return () => window.clearTimeout(id);
  }, [film, served]);

  const c = controlsOf(served?.a.parsed);
  // The controls follow the answer; an edit holds until the next answer comes.
  const [edit, setEdit] = useState<{ of: typeof served; c: Controls } | null>(null);
  // While a new answer loads (served null) the controls stay, with the last edit: the slider keeps its focus.
  const [lastC, setLastC] = useState<{ of: NonNullable<typeof served>; c: Controls | null } | null>(null);
  if (served && lastC?.of !== served) setLastC({ of: served, c });
  const draft = edit && (edit.of === served || !served) ? edit.c : c ?? lastC?.c ?? null;
  const timer = useRef<number | undefined>(undefined);
  const change = (next: Controls, now = false) => {
    setEdit({ of: served, c: next });
    window.clearTimeout(timer.current);
    const go = () => onQuestion(compose(next, lang));
    if (now) go(); else timer.current = window.setTimeout(go, 300);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const names = useMemo(() => [...new Set((gazetteer ?? []).map((e) => e[0]))], [gazetteer]);
  const [typed, setTyped] = useState<{ of: string; v: string } | null>(null);
  const placeText = typed && draft && typed.of === draft.place ? typed.v : draft?.place ?? '';
  const setPlaceText = (v: string) => { if (draft) setTyped({ of: draft.place, v }); };
  // The question asked back: the parts not understood, with the gazetteer's closest names.
  const heard = served?.a.unknown?.length ? served.a.parsed?.fragments?.filter((f) => f.role === 'unknown').map((f) => f.text) ?? [] : [];
  // By the error's code, never by its translated words.
  const local = ask.result && typeof ask.result === 'object' && 'error' in ask.result ? ask.result : null;
  const unknownPlace = local?.code === 'unknown-place' ? local.heard ?? null : null;
  const offers = useMemo(() => {
    // The service's own offers first (places and kinds), else the gazetteer's closest names.
    const own = served?.a.suggestions?.flatMap((x) => x.options) ?? [];
    if (own.length) return [...new Set(own)].slice(0, 3);
    const from = [...heard, ...(unknownPlace ? [unknownPlace] : [])];
    return gazetteer ? [...new Set(from.flatMap((h) => closest(h, gazetteer)))].slice(0, 3) : [];
  }, [served, unknownPlace, gazetteer]); // eslint-disable-line react-hooks/exhaustive-deps
  // After Clear or a chosen name the focus goes back to the search, never to the page.
  const focusSearch = () => requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.hud-search input')?.focus());
  const offer = (name: string) => {
    focusSearch();
    const src = served?.a.question ?? question;
    const bad = [...(served?.a.suggestions?.filter((x) => x.options.includes(name)).map((x) => x.text) ?? []), ...heard, ...(unknownPlace ? [unknownPlace] : [])].find((h) => src.toLowerCase().includes(h.toLowerCase()));
    // Replaced where it was heard (case and diacritics aside); not found: the question rewritten from the controls with
    // the name as the place, never the name appended.
    const at = bad ? fold(src).indexOf(fold(bad)) : -1;
    if (bad && at >= 0 && fold(src.slice(at, at + bad.length)) === fold(bad)) onQuestion(src.slice(0, at) + name + src.slice(at + bad.length));
    else if (draft) onQuestion(compose({ ...draft, place: name }, lang));
  };

  return (
    <section className="panel search-ask search-panel-answer" aria-label={t.panel}>
      <div className="search-ask-head">
        <button type="button" className="chip" aria-expanded={open} aria-controls={`${uid}-body`} onClick={() => setClosedFor(open ? question : null)}>{open ? t.hide : t.show}</button>
        <button type="button" className="chip" onClick={() => { focusSearch(); onClear(); }}>{t.clear}</button>
      </div>
      <div id={`${uid}-body`} hidden={!open}>
        {offers.length > 0 && (
          <p className="small">{t.mean}{' '}
            {offers.map((o, i) => <span key={o}>{i > 0 ? ', ' : ''}<button type="button" className="link-button" onClick={() => offer(o)}>{o}</button></span>)}?
          </p>
        )}
        {needsMe && (
          <p className="small">
            <button type="button" className="chip" style={{ minHeight: 44 }} onClick={askMe}>{t.useMe}</button>{' '}
            <span className="muted">{t.meWhy}</span>
          </p>
        )}
        {meErr && <p className="small" role="alert">{t.meDenied}</p>}
        <AskAnswerView lang={lang} place={place} manifest={manifest} served={served} result={ask.result} localNote={ask.localNote} howOpen={howOpen} showFragments={false} />
        {ask.ext && <ExtAnswerView a={ask.ext} lang={lang} fileName={`${place.id}-cautare`} onChoice={(q) => { focusSearch(); onQuestion(q); }} />}
        {draft && (
          <fieldset className="search-ask-controls">
            <legend className="visually-hidden">{ASK_T[lang].title}</legend>
            <label className="small">{t.place}
              <input type="text" list={`${uid}-places`} value={placeText} autoComplete="off" spellCheck={false}
                onChange={(e) => { setPlaceText(e.target.value); if (names.includes(e.target.value)) change({ ...draft, place: e.target.value }, true); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); change({ ...draft, place: placeText }, true); } }} />
              <datalist id={`${uid}-places`}>{names.slice(0, 400).map((n) => <option key={n} value={n} />)}</datalist>
            </label>
            <label className="small">{t.what}
              <select value={draft.kind} onChange={(e) => change({ ...draft, kind: e.target.value }, true)}>
                {ALL_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label[lang]}</option>)}
              </select>
            </label>
            {/* The method as a radio group under its name. */}
            <fieldset className="small search-ask-mode">
              <legend>{t.method}</legend>
              <label><input type="radio" name={`${uid}-mode`} checked={draft.mode === 'circle'} onChange={() => change({ ...draft, mode: 'circle' }, true)} /> {t.circle}</label>
              <label><input type="radio" name={`${uid}-mode`} checked={draft.mode === 'walk'} onChange={() => change({ ...draft, mode: 'walk' }, true)} /> {t.walk}</label>
            </fieldset>
            {draft.mode === 'walk'
              ? <label className="small">{t.how}: {draft.minutes} {t.minutes}
                  <input type="range" min={1} max={30} step={1} value={draft.minutes} aria-valuetext={valueText(draft, null, lang)}
                    onChange={(e) => { const m = Number(e.target.value); change({ ...draft, minutes: m, metres: m * 75 }); }} /></label>
              : <label className="small">{t.how}: {draft.metres} {t.metres}
                  <input type="range" min={100} max={3000} step={50} value={draft.metres} aria-valuetext={valueText(draft, null, lang)}
                    onChange={(e) => change({ ...draft, metres: Number(e.target.value) })} /></label>}
          </fieldset>
        )}
      </div>
    </section>
  );
}
