// A place search without any service: it looks through what the app already has (the landmarks, the neighbourhoods,
// the places next door, the other cities) and flies there. Keyboard: arrows and Enter; Escape closes.
// The same field takes a question ("how many schools within 10 minutes walk of ..."):
// a question (core/search-ask.ts isQuestion) goes to `onAsk`, any other text stays the place search. With the field
// empty and focused it shows questions that work here (drawn from the data); while a question is typed it completes
// the part the grammar expects next (core/ask.ts suggest: what to count, the distance, the place); after an answer the
// question's parts are underlined in the field itself (a mirror under the transparent input), each part said in words.
import { gazetteerHits, kindWord, rankHits } from '../core/place-hits';
import type React from 'react';
import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type ElementType } from 'react';
import { Search } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import type { Neighbour } from '../core/landmarks';
import type { Subunit } from '../core/subunits';
import type { Lang, Place } from '../core/types';
import { plainDashes, suggest, type Entry } from '../core/ask';
import { isQuestion } from '../core/search-ask';
import { MAX_QUESTION } from '../core/ask-api';
import { NUMBER_NOTE, searchPlaces, streetHits, streetsFirst, type StreetEntry } from '../core/street-search';
import { dataUrl } from '@orizont3d/data/data';
import { loadShard, placeNear, searchRows, shardKey, type NameHit } from '../core/name-index';
import { namesElsewhere, notFoundText, type Elsewhere } from '../core/name-elsewhere';
import { clashingRows, townLabels } from '../core/town-labels';
import { nearestTown, type NearTown } from '../core/near-town';

export interface Hit { id: string; name: string; kind: string; lng: number; lat: number; zoom: number; place?: string; /** a street's box [west, south, east, north]: the search flies to it */ bbox?: [number, number, number, number]; /** a name found in another place: the search runs there (`q`) */ q?: string }
export interface Underline { question: string; parts: { text: string; role: string | null }[] }

interface Props {
  lang: Lang;
  place: Place;
  places: Place[];
  landmarks?: FeatureCollection | null;
  subunits?: Subunit[];
  neighbours?: Neighbour[] | null;
  onGo: (hit: Hit) => void;
  /** A question typed in the field; without it the field is the place search alone. */
  onAsk?: (question: string) => void;
  /** The questions that work here, shown with the field empty. */
  examples?: string[];
  /** The place's gazetteer, for completing a question. */
  gazetteer?: Entry[] | null;
  /** The place's named streets (streets.json); a street is found by name, never by house number. */
  streets?: StreetEntry[] | null;
  /** The last answer's parts, underlined while the field holds that question. */
  underline?: Underline | null;
  /** The controls rewrote the question: the field shows it. */
  text?: string;
  /** The film (?film=ask): the hint as its placeholder. */
  placeholder?: string;
  /** The field's name and placeholder; default: what the field does ("Search a place", "Search a place or ask the
   *  map"). */
  label?: string;
  /** Extra class(es) on the root (a panel may restyle the field). */
  className?: string;
  /** Focus the field when it mounts. */
  autoFocus?: boolean;
  /** The field on as many lines as the question needs (a textarea, its mirror wrapping with
   *  it), and Escape with the list closed left to the panel (it closes the panel instead of emptying the field). */
  panel?: boolean;
}

const T = {
  ro: { label: 'Caută un loc', labelAsk: 'Caută un loc sau întreabă harta', kinds: { street: 'stradă', landmark: 'reper', subunit: 'cartier', neighbour: 'vecin', place: 'loc', town: 'localitate' } as Record<string, string>, ask: 'Întreabă', example: 'exemplu', complete: 'completare', askAnyway: 'Întreabă oricum', inPlace: (p: string) => `în ${p}`, noPlace: 'niciun loc; Enter întreabă harta', noStories: 'încă fără povești cartografice', namesDown: 'Numele de locuri nu se pot încărca acum.', credit: 'Nume de locuri: GeoNames (CC BY 4.0)', modePlace: 'Loc', modeAsk: 'Întrebare', roles: { place: 'de unde', what: 'ce', distance: 'cât de departe' } as Record<string, string>, parts: 'Părțile întrebării', n: (n: number) => `${n}${n % 100 === 0 || n % 100 >= 20 ? ' de' : ''} ${n === 1 ? 'sugestie' : 'sugestii'}` },
  en: { label: 'Search a place', labelAsk: 'Search a place or ask the map', kinds: { street: 'street', landmark: 'landmark', subunit: 'neighborhood', neighbour: 'next door', place: 'place', town: 'town' } as Record<string, string>, ask: 'Ask', example: 'example', complete: 'complete', askAnyway: 'Ask anyway', inPlace: (p: string) => `in ${p}`, noPlace: 'no place found; Enter asks the map', noStories: 'no map stories here yet', namesDown: 'Place names cannot be loaded right now.', credit: 'Place names: GeoNames (CC BY 4.0)', modePlace: 'Place', modeAsk: 'Question', roles: { place: 'from where', what: 'what', distance: 'how far' } as Record<string, string>, parts: 'The question\'s parts', n: (n: number) => `${n} ${n === 1 ? 'suggestion' : 'suggestions'}` },
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Enter with nothing chosen: a question is asked (undefined here, the caller asks); a name takes its first place,
 *  never "Ask anyway": with no place found, nothing. */
export function enterPick<O extends { id: string }>(asking: boolean, shown: O[]): O | undefined {
  return asking || shown[0]?.id === 'ask-anyway' ? undefined : shown[0];
}

/** APG combobox: Escape closes an open list first; with no list open it empties the field. */
export const escapeStep = (listOpen: boolean): 'close' | 'clear' => (listOpen ? 'close' : 'clear');
/** The arrows move the active option; from "none" (-1) ArrowDown reaches the first, ArrowUp stays on none/first. */
export const moveActive = (a: number, key: 'ArrowDown' | 'ArrowUp', len: number) => (key === 'ArrowDown' ? Math.min(len - 1, a + 1) : Math.max(0, a - 1));

type Option = { id: string; label: string; tag: string; act: () => void };

export function PlaceSearch({ lang, place, places, landmarks, subunits, neighbours, streets, onGo, onAsk, examples, gazetteer, underline, text, placeholder, label: named, className, autoFocus, panel = false }: Props) {
  const t = T[lang];
  const label = named || (onAsk ? t.labelAsk : t.label);
  const allPlaces = places;
  const uid = useId();
  const [q, setQ] = useState('');
  // Nothing active until the first arrow; Escape closes the list first, then empties.
  const [active, setActive] = useState(-1);
  const [closed, setClosed] = useState(false);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null), mirror = useRef<HTMLDivElement>(null);
  // the panel's field grows with its text (no scrollbar, the whole question seen)
  useLayoutEffect(() => { const el = input.current; if (!panel || !el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; });
  // The controls' question shown in the field (React's "adjust state on a prop change", during render).
  const [shownText, setShownText] = useState(text);
  if (text !== shownText) { setShownText(text); if (text !== undefined) setQ(text); }
  const index = useMemo<Hit[]>(() => [
    ...places.filter((p) => p.id !== place.id).map((p) => ({ id: `place/${p.id}`, name: p.name[lang], kind: 'place', lng: p.center[0], lat: p.center[1], zoom: p.camera.zoom, place: p.id })),
    ...(subunits ?? []).map((u) => ({ id: `sub/${u.id}`, name: u.name, kind: 'subunit', lng: u.label[0], lat: u.label[1], zoom: 14 })),
    ...((landmarks?.features ?? []) as unknown as { properties: { id: string; name: string; kind: string }; geometry: { coordinates: number[] } }[]).map((f) => ({ id: `lm/${f.properties.id}`, name: f.properties.name, kind: 'landmark', lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], zoom: 15.5 })),
    ...(neighbours ?? []).map((n) => ({ id: `nb/${n.id}`, name: n.name, kind: 'neighbour', lng: n.lon, lat: n.lat, zoom: 13 })),
    ...streetHits(streets ?? []),
  ], [places, place.id, lang, subunits, landmarks, neighbours, streets]);
  // with the street index loaded, its streets (with their boxes) stand for the gazetteer's street points
  const gazetteerHitsList = useMemo(() => (gazetteer ? gazetteerHits(gazetteer).filter((h) => !(streets?.length && h.kind === 'gz-street')) : []), [gazetteer, streets]);
  // An address that went to its street says the exact number is not available (aria-live); cleared when the text
  // changes.
  const [note, setNote] = useState('');
  // A name (not a question) the place does not have: said "Not found in <place>", and the other places whose
  // gazetteer has that exact name offered (their files read once, after a pause in the typing, only then).
  const [elsewhere, setElsewhere] = useState<{ text: string; list: Elsewhere[] } | null>(null);
  const asking = !!onAsk && isQuestion(q);
  const fq = fold(q.trim());
  // The place name index (GeoNames, our own data host, one small file per two letters, read once after a pause in the
  // typing): towns and villages by name, with or without diacritics. A town with none of our places near it says so.
  const [towns, setTowns] = useState<{ text: string; hits: NameHit[] } | null>(null);
  const [townsDown, setTownsDown] = useState(false);
  useEffect(() => {
    const text = q.trim(), key = shardKey(text);
    if (asking || !key) { setTowns(null); return; }
    let alive = true;
    const id = window.setTimeout(() => {
      loadShard(key, dataUrl).then((rows) => { if (alive) { setTownsDown(false); setTowns({ text, hits: searchRows(rows, text, 5) }); } })
        .catch(() => { if (alive) { setTowns(null); setTownsDown(true); } });
    }, 250);
    return () => { alive = false; window.clearTimeout(id); };
  }, [q, asking]);
  // Two rows of the same name and county: each says its nearest town, from the GeoNames cells the app reads for a
  // point (core/near-town.ts), read only for those rows and kept by place.
  const [nearTowns, setNearTowns] = useState<ReadonlyMap<string, NearTown | null>>(() => new Map());
  useEffect(() => {
    const hits = towns?.hits ?? [];
    const want = clashingRows(hits).map((i) => hits[i]).filter((h) => !nearTowns.has(h.id));
    if (!want.length) return;
    let alive = true;
    void Promise.all(want.map((h) => nearestTown({ name: h.name, lat: h.lat, lon: h.lng, geonameid: h.geonameid, country: h.country }, dataUrl).catch(() => null).then((t) => [h.id, t] as const)))
      .then((found) => { if (alive) setNearTowns((m) => new Map([...m, ...found])); });
    return () => { alive = false; };
  }, [towns]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = (s: string) => { setQ(s); setActive(-1); onAsk?.(s); };
  const options: Option[] = useMemo(() => {
    if (onAsk && !q.trim()) return focused ? (examples ?? []).map((e, i) => ({ id: `ex${i}`, label: e, tag: t.example, act: () => ask(e) })) : [];
    if (asking) {
      const done = q.trim();
      const more = gazetteer ? suggest(q, lang, gazetteer, 5).filter((s) => s !== done) : [];
      return [{ id: 'ask', label: done, tag: t.ask, act: () => ask(done) }, ...more.map((s, i) => ({ id: `c${i}`, label: s, tag: t.complete, act: () => { setQ(s); setActive(-1); input.current?.focus(); } }))];
    }
    if (fq.length < 2) return [];
    // The gazetteer's streets, squares, parks and institutions rank with the places (core/place-hits.ts); a text that ends in a
    // house number goes to its street (core/street-search.ts) and says the exact number is not available.
    const found = searchPlaces(q.trim(), index);
    const hits = found.number ? found.hits : streetsFirst(q.trim(), found.hits, rankHits(q, [...index, ...gazetteerHitsList]));
    const places = hits.map((h) => ({ id: h.id, label: h.name, tag: (t.kinds as Record<string, string>)[h.kind] ?? kindWord(h.kind, lang) ?? '', act: () => { onGo(h); setQ(''); setActive(-1); setNote(found.number ? NUMBER_NOTE[lang] : ''); } }));
    const townHits = towns?.text === q.trim() && !found.number ? towns.hits.filter((h) => !places.some((p) => fold(p.label) === fold(h.name))) : [];
    // the county beside the name, and a hint when two rows would read the same (core/town-labels.ts)
    const townLabel = townLabels(townHits, lang, (i) => nearTowns.get(townHits[i].id)?.name);
    const townOpts = townHits.map((h, i) => {
      const near = placeNear(h.lng, h.lat, allPlaces);
      return { id: h.id, label: townLabel[i], tag: near ? t.inPlace(near.name[lang]) : t.noStories, act: () => { onGo(near ? { id: h.id, name: h.name, kind: 'place', lng: near.center[0], lat: near.center[1], zoom: near.camera.zoom, place: near.id } : { id: h.id, name: h.name, kind: 'town', lng: h.lng, lat: h.lat, zoom: h.zoom }); setQ(''); setActive(-1); } };
    });
    // A name not found here: the other places that have it exactly (each opens there with the search run).
    const away = !places.length && elsewhere?.text === q.trim() ? elsewhere.list.map((e) => {
      const p = allPlaces.find((x) => x.id === e.place)!;
      return { id: `away/${e.place}`, label: e.name, tag: t.inPlace(p.name[lang]), act: () => { onGo({ id: `away/${e.place}`, name: e.name, kind: 'place', lng: p.center[0], lat: p.center[1], zoom: p.camera.zoom, place: e.place, q: e.name }); setQ(''); setActive(-1); } };
    }) : [];
    // The person stays in charge: any text can still be asked (by choosing it; Enter on a name never asks).
    if (!onAsk || q.trim().length < 3) return [...places, ...townOpts, ...away];
    return [...places, ...townOpts, ...away, { id: 'ask-anyway', label: q.trim(), tag: t.askAnyway, act: () => ask(q.trim()) }];
  }, [q, fq, focused, asking, examples, gazetteer, gazetteerHitsList, index, lang, elsewhere, towns, nearTowns]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nothing of this place answers the name (no question words): "Not found in <place>".
  const nothingHere = !asking && fq.length >= 3 && !options.some((o) => o.id !== 'ask-anyway' && !o.id.startsWith('away/') && !o.id.startsWith('gn/'));
  useEffect(() => {
    const text = q.trim();
    if (!nothingHere) return;
    let alive = true;
    const id = window.setTimeout(() => {
      void import('./place-card-data').then((m) => Promise.all(allPlaces.filter((p) => p.id !== place.id).map((p) => m.placeFile(`data/${p.id}/gazetteer.json`).then((g) => [p.id, plainDashes(g)] as const))))
        .then((pairs) => { if (alive) setElsewhere({ text, list: namesElsewhere(text, Object.fromEntries(pairs), place.id) }); });
    }, 400);
    return () => { alive = false; window.clearTimeout(id); };
  }, [nothingHere, q, place.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = focused && !closed ? options : [];
  // The number of suggestions is said once the typing has paused for 500 ms, and only when it changed.
  const [said, setSaid] = useState('');
  const count = shown.length;
  useEffect(() => { const id = setTimeout(() => setSaid(count ? t.n(count) : ''), 500); return () => clearTimeout(id); }, [count, q, t]);
  const marks = underline && underline.question === q ? underline.parts : null;
  const listId = `${uid}-list`, partsId = `${uid}-parts`;
  const Field = (panel ? 'textarea' : 'input') as ElementType;
  return (
    <div className={`place-search${panel ? ' is-panel' : ''}${className ? ` ${className}` : ''}`}>
      <label className="search-field">
        <Search size={13} strokeWidth={1.5} aria-hidden="true" />
        <span className="search-input">
          {marks && (
            <div ref={mirror} className="search-mirror" aria-hidden="true">
              {marks.map((p, i) => <span key={i} className={p.role ? `search-part is-${p.role}` : undefined}>{p.text}</span>)}
            </div>
          )}
          <Field ref={input} rows={panel ? 1 : undefined} autoFocus={autoFocus} type={panel ? undefined : 'search'} spellCheck={false} autoCorrect="off" autoCapitalize="off" value={q} placeholder={placeholder ?? label} aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={shown.length > 0} aria-haspopup="listbox" aria-controls={listId}
            aria-activedescendant={active >= 0 && shown[active] ? `${uid}-${shown[active].id}` : undefined} maxLength={MAX_QUESTION} aria-describedby={marks ? partsId : undefined}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            onScroll={(e: React.UIEvent<HTMLInputElement>) => { if (mirror.current) { mirror.current.scrollLeft = e.currentTarget.scrollLeft; mirror.current.scrollTop = e.currentTarget.scrollTop; } }}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setQ(e.target.value); setActive(-1); setClosed(false); setNote(''); }}
            onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setClosed(false); setActive((a) => moveActive(a, 'ArrowDown', shown.length)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => moveActive(a, 'ArrowUp', shown.length)); }
              else if (e.key === 'Enter') {
                // nothing chosen: a question is asked, a place search takes its first place
                const pick = active >= 0 ? shown[active] : enterPick(asking, shown);
                if (pick) { e.preventDefault(); pick.act(); setClosed(true); setActive(-1); }
                else if (asking) { e.preventDefault(); ask(q.trim()); setClosed(true); setActive(-1); }
                else if (panel) e.preventDefault(); // no new line in the panel's field
              }
              else if (e.key === 'Escape') { const step = escapeStep(shown.length > 0); if (step === 'clear' && panel) return; e.preventDefault(); if (step === 'close') { setClosed(true); setActive(-1); } else setQ(''); }
            }} />
        </span>
        {/* What Enter will do, in the field: a place search or a question. */}
        {onAsk && q.trim() ? <span className="search-mode mono muted" aria-hidden="true">{asking ? t.modeAsk : t.modePlace}</span> : null}
      </label>
      {marks && <p id={partsId} className="visually-hidden">{t.parts}: {marks.filter((p) => p.role).map((p) => `${p.text} (${t.roles[p.role!] ?? p.role})`).join(', ')}</p>}
      <ul id={listId} className="panel search-results" role="listbox" aria-label={label} hidden={shown.length === 0} style={shown.length === 0 ? { display: 'none' } : undefined}>
        {shown.map((o, i) => (
          // the first option is marked while nothing is active (Enter takes it), without being announced
          <li key={o.id} id={`${uid}-${o.id}`} role="option" aria-selected={i === active} className={i === active || (active < 0 && i === 0) ? 'is-active' : ''} data-implicit={active < 0 && i === 0 ? 'true' : undefined} onMouseDown={(e) => { e.preventDefault(); o.act(); }}>
            <span>{o.label}</span><small className="mono muted">{o.tag}</small>
          </li>
        ))}
      </ul>
      <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{said}</p>
      <p className="search-credit small muted" hidden={!shown.some((o) => o.id.startsWith('gn/'))}>{t.credit}</p>
      <p className="search-note small muted" role="status" aria-live="polite" aria-atomic="true" hidden={!note && !(townsDown && focused) && !(nothingHere && focused)}>{note || (townsDown && focused && fq.length >= 2 ? t.namesDown : nothingHere && focused ? notFoundText(place.name[lang], lang) : '')}</p>
    </div>
  );
}
