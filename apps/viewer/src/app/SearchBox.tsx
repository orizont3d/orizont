import { Suspense } from 'react';
import { places, placeIds } from '../core/config';
import { PRELAUNCH_TUNE_BUTTON } from '../core/prelaunch';
import { useSubunits } from '../core/subunits';
import { useLandmarks, useNeighbours } from '../core/landmarks';
import type { ToolProps } from '../ui/ToolColumn';
import { isListedCity } from '../core/place-tree';
import { ToolCommands } from '../ui/ToolCommands';
import { CommandResults } from '../ui/CommandResults';
import { PUBLIC } from '../core/public-build';
import { PlaceSearch, type Hit } from '../ui/PlaceSearch';
import { pickOpensPoint } from '../core/search-pick';
import { zoomForBbox, type StreetEntry } from '../core/street-search';
import type { AppState } from '../core/types';
import { SearchClear, SearchPanel, SearchTrigger, searchFieldText } from '../ui/SearchPanel';
import type { Dispatch, SetStateAction } from 'react';
import type { useLinkQuery, usePlaceSearch, useSearchExamples } from './use-place-search';
import type { useToolPanels } from './use-tool-panels';
import { SearchAsk } from './lazy-views';
import { SIMPLE } from './link-flags';
import { FILM_ASK } from './use-film-chrome';
import type { AppView } from './view';

interface SearchBoxProps {
  view: AppView;
  search: ReturnType<typeof usePlaceSearch>;
  linkQuery: ReturnType<typeof useLinkQuery>;
  streets: StreetEntry[] | null;
  searchExamples: ReturnType<typeof useSearchExamples>;
  landmarks: ReturnType<typeof useLandmarks>;
  subunits: ReturnType<typeof useSubunits>;
  neighbours: ReturnType<typeof useNeighbours>;
  /** The film mode of the link (`?film=ask` films the search field). */
  film: string | null;
  onShellChange: (patch: Partial<AppState>) => void;
  tools: ReturnType<typeof useToolPanels>;
  simpleToolProps: ToolProps;
  setTuneOn: Dispatch<SetStateAction<boolean>>;
  setTuneQuery: (query: string) => void;
  /** The point's own map (flag `loc`): a pick outside the open place opens that point (core/search-pick.ts). */
  onPoint?: (lat: number, lng: number) => void;
}

/** The search of the top bar: the short field that opens the panel, the panel with the place search and the answer
 *  to a question asked, and the commands found under them. */
export function SearchBox({ view, search, linkQuery, streets, searchExamples, landmarks, subunits, neighbours, film, onShellChange, tools, simpleToolProps, setTuneOn, setTuneQuery, onPoint }: SearchBoxProps) {
  const { state, goTo, lang, place, theme, mapInst, manifest } = view;
  const { searchQ, setSearchQ, askQ, searchText, setSearchText, searchOpen, openSearch, closeSearch, searchMarks, setSearchMarks, gazetteer } = search;
  const { qNote, searchChanged } = linkQuery;
  const { placeCardOpen, pickPlaceCard } = tools;
  return (
    <div className="hud-cell hud-search" data-tour="search">
            <SearchTrigger lang={lang} onOpen={openSearch} expanded={searchOpen} />
            <p className="search-note small muted" role="status" aria-live="polite" aria-atomic="true" hidden={!qNote}>{qNote}</p>
            {searchQ && !searchOpen && <SearchClear lang={lang} onClear={() => { searchChanged(); setSearchQ(null); setSearchMarks(null); setSearchText(''); }} />}
            <SearchPanel lang={lang} open={searchOpen} onClose={closeSearch}
              field={<PlaceSearch key={place.id} panel lang={lang} place={place} places={placeIds.map((id) => places[id]).filter((p) => !PUBLIC || isListedCity(p) || p.id === place.id)} landmarks={landmarks} subunits={subunits?.units} neighbours={neighbours} streets={streets} label={searchFieldText(lang)}
            onAsk={(q) => { if (film === 'ask') return; /* The film ends on Enter, no answer drawn */ searchChanged(); setSearchText(undefined); askQ(q); }} examples={searchExamples} gazetteer={gazetteer} underline={searchMarks} text={searchText} placeholder={film === 'ask' ? FILM_ASK[lang] : undefined}
            onGo={(h: Hit) => {
            closeSearch();
            searchChanged();
            if (h.place) { onShellChange({ place: h.place, ...(h.q ? { q: h.q } : {}) }); return; }
            const at = { lng: h.bbox ? (h.bbox[0] + h.bbox[2]) / 2 : h.lng, lat: h.bbox ? (h.bbox[1] + h.bbox[3]) / 2 : h.lat };
            if (onPoint && pickOpensPoint(at, place, true)) { onPoint(at.lat, at.lng); return; }
            if (placeCardOpen) pickPlaceCard([h.lng, h.lat]);
            goTo({ lng: at.lng, lat: at.lat, zoom: h.bbox ? zoomForBbox(h.bbox, window.innerWidth, window.innerHeight) : h.zoom, bearing: state.cam?.bearing ?? place.camera.bearing, pitch: state.cam?.pitch ?? place.camera.pitch }, 1.6);
          }} />}
              answer={searchQ && mapInst && <Suspense fallback={null}><SearchAsk key={place.id} map={mapInst} place={place} lang={lang} manifest={manifest} color={theme.ui?.['accent-graphic'] ?? theme.palette.accent} question={searchQ.q} ask={searchQ.n} gazetteer={gazetteer} film={film === 'ask'} onText={setSearchText}
              onQuestion={(q) => { searchChanged(); setSearchText(q); askQ(q); }} onUnderline={setSearchMarks} onClear={() => { searchChanged(); setSearchQ(null); setSearchMarks(null); setSearchText(''); }} /></Suspense>}
                after={<>{SIMPLE && !PUBLIC && <ToolCommands tools={simpleToolProps} onDone={closeSearch} />}{PRELAUNCH_TUNE_BUTTON && <CommandResults lang={lang} runners={{ 'tune.set': () => setTuneOn(true) }} openEffect={(fid) => { setTuneQuery(fid); setTuneOn(true); }} onDone={closeSearch} />}</>} />
          </div>
  );
}
