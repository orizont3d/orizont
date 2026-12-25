// Map first: the map fills the viewport; the status rail, the story rail, the layer stack, the inspector,
// the story HUD and the time control sit over it. The data view replaces the map as a full-screen table (D8).
import { useEffect, useState, type ReactNode } from 'react';
import { BottomSheet } from './BottomSheet';
import { Stars } from './Stars';
import { PanelFold } from './PanelFold';
import { RightColumn } from './RightColumn';
import { foldBarOn } from '../core/panel-fold';
import { PANELS } from '../core/panel-layout';
import type { Lang } from '../core/types';
import { media } from '../core/breakpoints';

import { catalogPair } from '../i18n';
interface Props {
  lang: Lang;
  view: 'map' | 'list';
  /** Photo mode: the panels are hidden, the map fills the page. */
  photo?: boolean;
  /** The scale bar hidden (element 14: the screen instruments switched like layers). */
  noScale?: boolean;
  /** The start screen: the globe and the home card, no panels. */
  home?: boolean;
  /** The map flying down from the start globe: the start's stars stay behind it. */
  handoff?: boolean;
  homeView?: ReactNode;
  /** The ring of the 30 days around the start globe (lazy). */
  homeRing?: ReactNode;
  /** The start screen folded to the globe and the ring; the button toggles it. */
  bare?: boolean;
  /** Only the top bar, the map and this one control (`?film=neighbours`). */
  film?: ReactNode;
  onBare?: () => void;
  /** The Play page is open: the story panel replaces the side panels. */
  playing?: boolean;
  reducedMotion?: boolean;
  /** The layer stack is shown (else the inspector takes its place). */
  layersOpen?: boolean;
  /** Camera telemetry for the badge (zoom, pitch, bearing, projection). */
  telemetry?: string;
  summary: string;
  topHud: ReactNode;
  map: ReactNode;
  stories: ReactNode;
  layers: ReactNode;
  inspector: ReactNode;
  storyHud: ReactNode;
  timeControl: ReactNode;
  loading: ReactNode;
  dataView: ReactNode;
  /** The simple interface (core/ui-simple.ts): its panels (ui/SimplePanels.tsx, the time card inside them) replace the
   *  side panels, the bottom sheet and the free time card. */
  simplePanels?: ReactNode;
}

const T = catalogPair('shell2');

/** Narrow screens (phones, small tablets) get the bottom sheet instead of the floating panels. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => window.matchMedia(media('--below-large')).matches);
  useEffect(() => {
    const mq = window.matchMedia(media('--below-large'));
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

export function Shell({ lang, view, photo, noScale, home, handoff = false, bare = false, film, onBare, homeView, homeRing, playing = false, reducedMotion = false, layersOpen = true, telemetry, summary, topHud, map, stories, layers, inspector, storyHud, timeControl, loading, dataView, simplePanels }: Props) {
  const narrow = useNarrow();
  // The new layout: the layer stack fills the right column, the inspector folds under it (ui/RightColumn.tsx).
  const newLayout = typeof window !== 'undefined' && foldBarOn(window.location.search);
  return (
    <div className={`app-shell view-${view}${photo ? ' is-photo' : ''}${noScale ? ' hide-scale' : ''}${layersOpen ? '' : ' layers-hidden'}${narrow ? ' is-narrow' : ''}${home ? ' is-home' : ''}${handoff && !home ? ' is-handoff' : ''}${home && bare ? ' is-bare' : ''}${playing ? ' is-playing' : ''}${film ? ' is-film' : ''}`}>
      <nav aria-label={T[lang].skip}><a className="skip-link" href={view === 'list' ? '#lista' : '#continut'}>{T[lang].skip}</a></nav>
      {topHud}
      <main className="map-stage" id="continut" tabIndex={-1}>
        {view === 'list' ? dataView : (
          <>
            {(home || handoff) && <Stars reducedMotion={reducedMotion} />}
            {map}
            <p className="visually-hidden" aria-live="polite">{summary}</p>
            {film ? <>{film}</> : <>
            {loading}
            {home && !photo && homeRing}
            {home && !photo && homeView}
            {home && !photo && onBare && <button type="button" className="chip bare-toggle" aria-pressed={bare} aria-keyshortcuts="h" title="H" onClick={onBare}>{bare ? T[lang].full : T[lang].bare}</button>}
            {home || (playing && narrow) ? null : simplePanels ? simplePanels : narrow && !photo ? (
              <BottomSheet lang={lang} tabs={[
                { id: 'story', label: T[lang].story, content: stories },
                { id: 'layers', label: T[lang].layers, content: <>{layers}{inspector}</> },
              ]} />
            ) : (
              <>
                {/* While a story plays, its panel takes the left side; the layers and the inspector stay on the right. */}
                {photo ? <>{!playing && stories}{layers}{inspector}</> : PANELS.map((p) => {
                  // The content of each panel by its id (core/panel-layout.ts says where it sits and whether it folds).
                  const content = p.id === 'stories' ? (playing ? null : stories) : p.id === 'layers' ? (newLayout ? <RightColumn lang={lang} layers={layers} inspector={inspector} /> : <>{layers}{inspector}</>) : null;
                  return content ? <PanelFold key={p.id} panel={p} lang={lang}>{content}</PanelFold> : null;
                })}
              </>
            )}
            {storyHud}
            {!simplePanels && timeControl}
            <p className="tech-badge mono">MapLibre GL JS 6 · PMTiles · Open Data{telemetry ? <span className="telemetry"> · {telemetry}</span> : null}</p>
            </>}
          </>
        )}
      </main>
    </div>
  );
}
