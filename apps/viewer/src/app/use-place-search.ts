// The search of the top bar: its state, the names it searches (the place's gazetteer and street index) and the two
// links that run a search when the app opens (`q=` and `go=`).
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { plainDashes, type Entry } from '../core/ask';
import { isLocId } from '../core/loc-id';
import type { useLandmarks } from '../core/landmarks';
import { gazetteerHits } from '../core/place-hits';
import { examples, kindsPresent } from '../core/search-ask';
import { qAction, qStep } from '../core/search-link';
import { NUMBER_NOTE, streetHits, zoomForBbox, type StreetEntry } from '../core/street-search';
import type { useSubunits } from '../core/subunits';
import { namedOf, resolveGo } from '../core/try-link';
import type { AppState, Camera, HandoffCamera, Lang, Place } from '../core/types';
import type { Underline } from '../ui/PlaceSearch';
import { useSearchShortcut } from '../ui/SearchPanel';
import { manifestLists } from '@orizont3d/data/data';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Map as MLMap } from 'maplibre-gl';
import { warmPlace } from '../core/place-warm';

type GoTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;
/** Which place's names have answered (loaded, or found absent). */
type NamesFor = { gazetteer: string | null; streets: string | null };

/** The search panel's state (the question asked, the field's text, open or not) and the place's gazetteer. */
export function usePlaceSearch(place: Place, placeManifest: Manifest | null) {
  // A question typed in the search at the top; its answer under the search, on the map until a new question
  // (ui/SearchAsk.tsx); the field's text rewritten by the answer's controls; its parts underlined. The question and a
  // count bumped on each ask, so the same question asked again runs again (a retry).
  const [searchQ, setSearchQ] = useState<{ q: string; n: number } | null>(null);
  const askQ = (q: string) => setSearchQ((o) => ({ q, n: (o?.n ?? 0) + 1 }));
  const [searchText, setSearchText] = useState<string | undefined>(undefined);
  // The panel under the header, opened by the header's short field, a key or ⌘K.
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback((first?: string) => { if (first) setSearchText(first); setSearchOpen(true); }, []);
  // The search opened on the start globe looks in the current place too, so the place's files are asked for now
  useEffect(() => { if (searchOpen) warmPlace(place.id); }, [searchOpen, place.id]);
  const closeSearch = useCallback(() => { setSearchOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('.search-trigger')?.focus()); }, []);
  useSearchShortcut(() => setSearchOpen(true));
  const [searchMarks, setSearchMarks] = useState<Underline | null>(null);
  const [gazetteer, setGazetteer] = useState<Entry[] | null>(null);
  // Which place's names have answered (loaded, or found absent): the link's `q` waits for both, not for a timer.
  const [namesFor, setNamesFor] = useState<{ gazetteer: string | null; streets: string | null }>({ gazetteer: null, streets: null });
  // Asked only when the place's manifest lists it (a zone such as cheile-aiudului has none: no 404)
  const hasGazetteer = placeManifest ? manifestLists(placeManifest, 'gazetteer.json') : null;
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- the state is reset with what the effect follows
    let alive = true; setGazetteer(null); setSearchQ(null); setSearchMarks(null);
    if (hasGazetteer === null) return () => { alive = false; };
    if (!hasGazetteer) { setNamesFor((n) => ({ ...n, gazetteer: place.id })); return () => { alive = false; }; }
    void import('../ui/place-card-data').then((m) => m.placeFile(`data/${place.id}/gazetteer.json`)).then((g) => { if (alive) { setGazetteer(plainDashes(g)); setNamesFor((n) => ({ ...n, gazetteer: place.id })); } });
    return () => { alive = false; };
  }, [place.id, hasGazetteer]);
  return { searchQ, setSearchQ, askQ, searchText, setSearchText, searchOpen, openSearch, closeSearch, searchMarks, setSearchMarks, gazetteer, namesFor, setNamesFor };
}

/** The place's named streets (data/<place>/streets.json); null when the place has no street index. */
export function useStreetIndex(place: Place, setNamesFor: Dispatch<SetStateAction<NamesFor>>, live = true) {
  // The place's named streets for the search (data/<place>/streets.json, from the street-index step); absent = no
  // street search
  const [streets, setStreets] = useState<StreetEntry[] | null>(null);
  useEffect(() => {
    let alive = true; setStreets(null);
    // On the start globe, not before the visitor shows interest in the place (core/place-warm.ts)
    if (!live) return () => { alive = false; };
    // a point's place (flag `loc`) has no folder: no street index to ask for
    if (isLocId(place.id)) { setNamesFor((n) => ({ ...n, streets: place.id })); return () => { alive = false; }; }
    void import('../ui/place-card-data').then((m) => m.placeFile(`data/${place.id}/streets.json`)).then((g) => { if (alive) setStreets(Array.isArray(g) ? (g as StreetEntry[]) : null); }).catch(() => {}).finally(() => { if (alive) setNamesFor((n) => ({ ...n, streets: place.id })); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setNamesFor is a state setter, stable; the place is read by its id
  }, [place.id, live]);
  return streets;
}

/** The example questions under the search field, from the kinds of places the place has. */
export function useSearchExamples(manifest: Manifest | null, gazetteer: Entry[] | null, lang: Lang) {
  const searchExamples = useMemo(() => {
    const st = (manifest?.services?.stats ?? {}) as Record<string, unknown>, has = (k: string) => typeof st[k] === 'number' && (st[k] as number) > 0;
    const present = new Set([...(has('schools_n') ? ['school', 'kindergarten'] : []), ...(has('health_n') ? ['hospital', 'clinic', 'doctors'] : []), ...(has('culture_n') ? ['museum', 'library', 'theatre'] : [])]);
    return gazetteer ? examples(lang, kindsPresent(present), gazetteer) : [];
  }, [manifest, gazetteer, lang]);
  return searchExamples;
}

interface LinkQueryArgs {
  state: AppState;
  update: (patch: Partial<AppState>) => void;
  goTo: GoTo;
  place: Place;
  lang: Lang;
  mapInst: MLMap | null;
  namesFor: NamesFor;
  streets: StreetEntry[] | null;
  gazetteer: Entry[] | null;
  openSearch: (first?: string) => void;
  askQ: (q: string) => void;
}

/** The link's `q=` (core/search-link.ts): run once per place and text, once the map and the names are in. */
export function useLinkQuery({ state, update, goTo, place, lang, mapInst, namesFor, streets, gazetteer, openSearch, askQ }: LinkQueryArgs) {
  // The "Try it" link with `q=` (core/search-link.ts). The map stayed on the default view and `q` left the link. Now
  // it runs once per place and text (qStep), after the map is made and the place's names have answered (gazetteer and
  // street index loaded or absent; at most 5 s): a question is asked as if typed, an exact street or name flies there
  // (an address to its street, with the number said not available), anything else opens the search with the words. `q`
  // stays in the link until the person changes the search (searchChanged).
  const qRan = useRef<string | null>(null);
  const [qTimedOut, setQTimedOut] = useState<string | null>(null);
  const [qNote, setQNote] = useState('');
  const namesReady = namesFor.gazetteer === place.id && namesFor.streets === place.id;
  useEffect(() => {
    const step = qStep({ q: state.q, place: place.id, home: state.home, story: state.story, mapReady: !!mapInst, namesReady, timedOut: qTimedOut === `${place.id}|${state.q}`, lastKey: qRan.current });
    if (step.kind === 'wait') {
      const key = `${place.id}|${state.q}`;
      const id = window.setTimeout(() => setQTimedOut(key), 5000);
      return () => window.clearTimeout(id);
    }
    if (step.kind !== 'run') return;
    qRan.current = step.key;
    const q = state.q!;
    const a = qAction(q, [...streetHits(streets ?? []), ...(gazetteer ? gazetteerHits(gazetteer) : [])]);
    if (a.kind === 'ask') { openSearch(a.text); askQ(a.text); return; }
    if (a.kind === 'open') { openSearch(a.text); return; }
    const h = a.hit;
    // eslint-disable-next-line react/set-state-in-effect -- the state is reset with what the effect follows
    setQNote(a.number ? NUMBER_NOTE[lang] : '');
    goTo({ lng: h.bbox ? (h.bbox[0] + h.bbox[2]) / 2 : h.lng, lat: h.bbox ? (h.bbox[1] + h.bbox[3]) / 2 : h.lat, zoom: h.bbox ? zoomForBbox(h.bbox, window.innerWidth, window.innerHeight) : h.zoom, bearing: place.camera.bearing, pitch: place.camera.pitch }, 1.6);
  }, [state.q, state.home, state.story, place.id, mapInst, namesReady, qTimedOut]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The person changed the search: the link's `q` (and its note) have done their part. */
  const searchChanged = () => { setQNote(''); if (state.q) update({ q: undefined }); };
  return { qNote, searchChanged };
}

interface GoLinkArgs {
  state: AppState;
  update: (patch: Partial<AppState>) => void;
  goTo: GoTo;
  place: Place;
  subunits: ReturnType<typeof useSubunits>;
  landmarks: ReturnType<typeof useLandmarks>;
  openSearch: (first?: string) => void;
}

/** The link's `go=` (core/try-link.ts): fly to the named neighborhood or landmark, or open the search with the words. */
export function useGoLink({ state, update, goTo, place, subunits, landmarks, openSearch }: GoLinkArgs) {
  // The launch's "Try it" link (`go=`, core/try-link.ts): once the place's neighborhoods and landmarks are in (or 5 s have
  // passed), fly to the named one and drop `go` from the link; a name not found opens the search with the words typed.
  useEffect(() => {
    const go = state.go;
    if (!go || state.home || state.story) return;
    const ready = (subunits !== null || !place.sources.subunits) && (landmarks !== null || !place.sources.landmarks);
    const settle = () => {
      const hit = resolveGo(go, namedOf(subunits?.units, landmarks));
      update({ go: undefined });
      if (hit) goTo({ lng: hit.lng, lat: hit.lat, zoom: hit.zoom, bearing: place.camera.bearing, pitch: place.camera.pitch }, 1.6);
      else openSearch(go);
    };
    if (ready) { settle(); return; }
    const id = window.setTimeout(settle, 5000);
    return () => window.clearTimeout(id);
  }, [state.go, state.home, state.story, subunits, landmarks, place]); // eslint-disable-line react-hooks/exhaustive-deps
}
