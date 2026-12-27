import { Suspense } from 'react';
import { places, placeIds } from '../core/config';
import type { ViewshedInfo } from '../map/viewshed-layer';
import { sunAt } from '../map/atmosphere';
import { type OdModule, type Row } from '../core/module';
import { modules as allModules } from '../core/modules';
import { stories, type Story } from '../core/stories';
import { useSubunits } from '../core/subunits';
import { useBoundary } from '../core/boundary';
import { viewshedNote } from '../ui/viewshed-note';
import { TOOLS_ON } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';
import type { AppState, Theme } from '../core/types';
import { LayerPanel } from '../ui/LayerPanel';
import { useModuleOrder } from '../ui/useModuleOrder';
import { StoryPanel } from '../ui/StoryPanel';
import { shownWidgets } from '../core/screen-widgets';
import { current } from '../core/sun';
import type { ComponentProps, Dispatch, SetStateAction } from 'react';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { useStoryPlayback } from './use-story-playback';
import type { useLayerInspection } from './use-layer-inspection';
import type { useSkyViews } from './use-sky-views';
import { Inspector } from './lazy-views';
import { SIMPLE } from './link-flags';
type Update = (patch: Partial<AppState>) => void;

// The side panels wired to the app: the story list, the layer stack and the inspector of one layer.

interface StoryListProps {
  state: AppState;
  lang: Lang;
  place: Place;
  theme: Theme;
  outline: ReturnType<typeof useBoundary>;
  /** The stories opened and played on this browser. */
  unlocked: Set<string>;
  played: Set<string>;
  /** The open story and where its tour stands. */
  story: Story | undefined;
  play: PlayState | null;
  playback: ReturnType<typeof useStoryPlayback>;
  onToggle: (mod: OdModule, on: boolean) => void;
}

/** The place's stories, one a day (the variants of a story are not listed), with the open one's steps. */
export function StoryList({ state, lang, place, theme, outline, unlocked, played, story, play, playback, onToggle }: StoryListProps) {
  const { onExplore, onPlay, onStory, onRead, onPresent, onStopStory, moveTo } = playback;
  return (
        <StoryPanel
          stories={stories.filter((s) => s.place === state.place && s.day > 0 && !(s as { variantOf?: string }).variantOf)}
          allStories={stories}
          placeNames={Object.fromEntries(placeIds.map((id) => [id, places[id].name[lang]]))}
          lang={lang}
          placeName={place.name[lang]}
          modules={allModules}
          theme={theme}
          outline={outline}
          unlocked={unlocked}
          played={played}
          active={story}
          play={play}
          onExplore={onExplore}
          onPlay={onPlay}
          onOpenStory={onStory}
          onRead={onRead}
          onPresent={TOOLS_ON ? onPresent : undefined}
          onStop={onStopStory}
          onStep={moveTo}
          activeIds={state.modules}
          onToggleModule={(id, on) => { const mod = allModules[id]; if (mod) onToggle(mod, on); }}
        />
  );
}

interface LayerStackProps {
  state: AppState;
  update: Update;
  lang: Lang;
  place: Place;
  theme: Theme;
  moduleOrder: ReturnType<typeof useModuleOrder>;
  /** The layers the place offers. */
  available: OdModule[];
  /** The offered layers with no own data here, each with its cascade answer (empty while the flag is off). */
  cascade?: ComponentProps<typeof LayerPanel>['cascade'];
  inspected: OdModule | undefined;
  rows: Record<string, Row[]>;
  opacity: Record<string, number>;
  setOpacity: Dispatch<SetStateAction<Record<string, number>>>;
  widgets: ReturnType<typeof shownWidgets>;
  /** The default relief is what the 3D map stands on (no active layer brings its own). */
  defaultRelief?: boolean;
  onToggle: (mod: OdModule, on: boolean) => void;
  setInspectId: (id: string | undefined) => void;
}

/** The layer stack: the layers on and off, their opacity, and the screen's instruments. */
export function LayerStack({ state, update, lang, place, theme, moduleOrder, available, cascade, inspected, rows, opacity, setOpacity, widgets, defaultRelief, onToggle, setInspectId }: LayerStackProps) {
  return <LayerPanel defaultRelief={defaultRelief} order={moduleOrder} available={available} cascade={cascade} activeIds={state.modules} inspectId={inspected?.id} place={place} theme={theme} lang={lang} counts={Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, r.length]))} opacity={opacity} onToggle={onToggle} onInspect={setInspectId} onOpacity={(id, v) => setOpacity((o) => ({ ...o, [id]: v }))} widgets={{ shown: widgets, onSet: (ui) => update({ ui }), towns: SIMPLE ? { available: !!place.sources.neighbours } : undefined }} onAll={(on) => update({ modules: on ? available.filter((m) => !m.group || available.find((o) => o.group === m.group) === m).map((m) => m.id) : [] })} />;
}

interface LayerInspectorProps {
  state: AppState;
  update: Update;
  lang: Lang;
  place: Place;
  /** The map's copy of the place (its global layers filled while core/layer-cascade-flag.ts is on), for the sheet. */
  mapPlace: Place;
  theme: Theme;
  looks: FxValues;
  inspected: OdModule;
  active: OdModule[];
  rows: Record<string, Row[]>;
  manifest: Manifest | null;
  inspection: ReturnType<typeof useLayerInspection>;
  subunits: ReturnType<typeof useSubunits>;
  story: Story | undefined;
  cellPick: ReturnType<typeof useSkyViews>['cellPick'];
  viewshedInfo: ViewshedInfo | null;
  openSky: ReturnType<typeof useSkyViews>['openSky'];
  flyToSubunit: (lonlat: [number, number]) => void;
  setAreaStatsOpen: (open: boolean) => void;
  setInspectId: (id: string | undefined) => void;
}

/** The inspector of one active layer: its figures, its values per neighborhood, its variants. */
export function LayerInspector({ state, update, lang, place, mapPlace, theme, looks, inspected, active, rows, manifest, inspection, subunits, story, cellPick, viewshedInfo, openSky, flyToSubunit, setAreaStatsOpen, setInspectId }: LayerInspectorProps) {
  const { ranking, slope, unitTable } = inspection;
  return (
    <Suspense fallback={null}>
        <Inspector
          mod={inspected}
          tabs={active}
          rows={rows[inspected.id] ?? []}
          place={mapPlace}
          theme={theme}
          lang={lang}
          total={manifest?.[inspected.requires[0]]}
          ranking={ranking}
          slope={slope}
          unitTable={unitTable}
          onAreaStats={TOOLS_ON && unitTable && place.sources.services ? () => setAreaStatsOpen(true) : undefined}
          approxUnits={!!subunits?.units[0]?.approx}
          onFly={flyToSubunit}
          pickedCell={cellPick && cellPick.place === place.id ? (() => { const r = (rows[inspected.id] ?? []).find((x) => x.id === cellPick.id); return typeof r?.lng === 'number' && typeof r?.lat === 'number' ? { id: cellPick.id, lng: r.lng, lat: r.lat } : cellPick; })() : null}
          onSky={TOOLS_ON ? (lng, lat) => openSky(lng, lat) : undefined}
          story={story}
          live={inspected.id === 'vedere' ? viewshedNote(viewshedInfo, lang, looks.viewshed.radiusKm) : undefined}
          sun={inspected.recipe ? (() => { const s = sunAt(place, state.t); return { azimuth: s.azimuth, altitude: s.altitude }; })() : undefined}
          split={state.split}
          onSplit={TOOLS_ON ? (sp) => update({ split: sp, epoch: sp ? sp[0] : undefined }) : undefined}
          variant={state.variant?.[inspected.id]}
          hour={(() => { const c = current(place, state.t); return c.hours + c.minutes / 60; })()}
          onVariant={(id, v) => update({ variant: { ...(state.variant ?? {}), [id]: v } })}
          onInspect={setInspectId}
          onViewTable={() => update({ view: 'list' })}
        />
    </Suspense>
  );
}
