import { Suspense } from 'react';
import { places, placeIds } from '../core/config';
import { scalesTour, stories, type Story } from '../core/stories';
import { shownOnHome } from '../core/home-places';
import { openPanel } from '../core/ui-simple';
import { listedPlaces } from '../core/place-tree';
import { PlaceTree } from '../ui/PlaceTree';
import { PUBLIC } from '../core/public-build';
import { TOOLS_ON } from '../ui/incubator-tools';
import { Home } from '../ui/Home';
import type { useHomeGlobe } from './use-home-globe';
import type { useSkyViews } from './use-sky-views';
import { StartGlobe, loadLocView, LocPointForm, StartRing } from './lazy-views';
import { LOC_FLAG } from '../core/loc-flag';
import type { HandoffCamera } from '../core/types';
import { GlobePoster } from '@od/story-scene/start/globe-start/poster';
import type { LiveGlobe } from '@od/story-scene/start/globe-start/live-globe-data';
import { SIMPLE } from './link-flags';
import { GLOBE_F2, GLOBE_F2_FLAG } from '../core/globe-f2-flag';
import { useStartPossible } from './use-start-possible';
import { globalEntryOffered } from '../core/global-entry';
import type { AppView } from './view';

// The start screen wired to the app: the panel beside the globe, and the globe itself with its ring of stories.

interface HomeViewProps {
  view: AppView;
  home: ReturnType<typeof useHomeGlobe>;
  /** How many days of stories each place has. */
  daysByPlace: Record<string, number>;
  onPlay: (s: Story) => void;
  /** The start card's Play: the story opens as Story. */
  onStory: (s: Story) => void;
  startTour: (id: string) => void;
  setSpace: ReturnType<typeof useSkyViews>['setSpace'];
}

/** The start screen's panel: the places, their tours, the time machine. */
export function HomeView({ view, home, daysByPlace, onPlay, onStory, startTour, setSpace }: HomeViewProps) {
  const { state, update, lang } = view;
  const { startCard, setStartCard, pickPlace, when, quakes } = home;
  // The count of places a story could be made in; null (and never asked for) without the flag.
  const possible = useStartPossible();
  // The global view's switch, off on every load; the link follows it (`global=1`, core/url-state.ts).
  const live = globalEntryOffered(window.location.search) ? { on: !!state.global, onToggle: () => update({ global: !state.global || undefined }) } : undefined;
  // M4 (flag `loc`): "Pick a point", the keyboard's way to any point of the globe (app/loc-view.tsx, lazy).
  const pickPoint = LOC_FLAG.enabled ? <Suspense fallback={null}><LocPointForm lang={lang} deps={{ home: true, pickPlace, setStartCard, lang }} /></Suspense> : undefined;
  const nearPoint = LOC_FLAG.enabled ? (lat: number, lon: number) => { void loadLocView().then((m) => m.openPoint(lat, lon, { home: true, pickPlace, setStartCard, lang })); return true; } : undefined;
  return (
    <Home lang={lang} start={PUBLIC ? { stories, card: startCard, onCard: setStartCard, onPlay: (s) => { setStartCard(null); onStory(s); }, onAll: (id) => { setStartCard(null); pickPlace(id); openPanel('stories'); }, f2: GLOBE_F2_FLAG.enabled ? { possible, source: GLOBE_F2.possibleFrom } : undefined, pickPoint, nearPoint, live, onLang: () => update({ lang: lang === 'ro' ? 'en' : 'ro' }) } : undefined} live={PUBLIC ? undefined : live} places={SIMPLE ? listedPlaces(placeIds.map((id) => places[id])) : [...placeIds].filter((id) => shownOnHome(places[id])).sort((a, b) => (daysByPlace[b] ?? 0) - (daysByPlace[a] ?? 0)).map((id) => places[id])}
        tree={SIMPLE ? (list) => <PlaceTree places={list} lang={lang} onPick={pickPlace} filterable={list.length > 1} /> : undefined} days={daysByPlace} onPick={pickPlace} onTour={startTour} onScales={() => onPlay(scalesTour())}
        when={state.when} quakes={quakes} onWhen={(w) => update({ when: w })}
        onShow={TOOLS_ON ? (body) => setSpace({ focus: body, at: when ?? new Date() }) : undefined} />
  );
}

/** The start globe and, in a private build, the ring of stories around it. */
export function HomeRing({ view, home, onExplore, live }: { view: AppView; home: ReturnType<typeof useHomeGlobe>; onExplore: (s: Story) => void;
  /** The global view's layers, drawn on the start globe while its panel is open (globe-start/live-overlay.ts). */
  live?: LiveGlobe | null }) {
  const { state, update, lang, reducedMotion } = view;
  const { setStartCard, pickPlace, when, homeCities } = home;
  const onCity = PUBLIC ? (id: string) => setStartCard(id) : pickPlace;
  // M4 (flag `loc`): a point picked anywhere on the globe lands with the id `loc:<lat>,<lng>` (globe-start/point-pick.ts).
  const onPick = (id: string, from?: HandoffCamera) => {
    if (LOC_FLAG.enabled && id.startsWith('loc:')) { void loadLocView().then((m) => m.openFromFlight(id, from, { home: true, pickPlace, setStartCard, lang })); return; }
    onCity(id, from);
  };
  return (
    // L5: the poster also while the globe's own code loads (the same picture StartGlobe keeps until its first frame).
    <Suspense fallback={<GlobePoster lang={lang} />}><StartGlobe when={when} onPick={onPick} cities={homeCities} still={!!state.bare || reducedMotion} accent="#ff6a00" lang={lang} pointPick={LOC_FLAG.enabled} live={live} />{!PUBLIC && <StartRing stories={stories} lang={lang} reducedMotion={reducedMotion} bare={!!state.bare} onOpen={onExplore} onList={() => update({ view: 'list' })} />}</Suspense>
  );
}
