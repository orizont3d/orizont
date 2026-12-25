// The Orizont entry: one place on the map, its layers with their legends, and its stories to read. The first
// state comes from the link (`?place=<id>&theme=<id>&m=<layer>,<layer>&cam=lng,lat,zoom,bearing,pitch`), and the link
// follows the view.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import { AdoptHost } from './adopt/AdoptHost';
import { placeIds, places, themeAsShown, themeIds } from './core/config';
import { coreLang, initialCoreState, placeCamera, stepCamera, storiesOfPlace } from './core/core-entry';
import { dataDay, useManifest } from '@orizont3d/data/manifest';
import { availableModules, toggleModule, type OdModule } from './core/module';
import { modules as allModules } from './core/modules';
import { prefersReducedMotion } from './core/motion';
import { stories, type Story } from './core/stories';
import { themeVars } from './core/theme-vars';
import type { AppState, Camera } from './core/types';
import { writeState } from './core/url-state';
import { MapView } from './map/MapView';
import { LayerPanel } from './ui/LayerPanel';
import { MapLegend } from './ui/MapLegend';
import { PlayStory } from './ui/PlayStory';
import { Shell } from './ui/Shell';
import { StoryList } from './ui/StoryList';

import { text } from './i18n';
type Go = { id: number; cam?: Camera; duration?: number };

export default function AppCore() {
  const [state, setState] = useState<AppState>(() => initialCoreState(window.location.search, places, placeIds, themeIds, allModules));
  const [story, setStory] = useState<Story | null>(null);
  const [step, setStep] = useState(0);
  const [inspect, setInspect] = useState<string | undefined>();
  const [go, setGo] = useState<Go>({ id: 0 });
  // The map, for the added tools (adopt/): MapView reports it when it is made and null when it is gone.
  const [mapInst, setMapInst] = useState<MLMap | null>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const lang = coreLang(state, navigator.language);
  const place = places[state.place];
  const theme = useMemo(() => themeAsShown(state.theme), [state.theme]);
  const manifest = useManifest(place);
  const available = useMemo(() => availableModules(allModules, place), [place]);
  const active = useMemo(() => state.modules.map((id) => available.find((m) => m.id === id)).filter((m): m is OdModule => !!m), [state.modules, available]);
  const inspected = active.find((m) => m.id === inspect) ?? active[0];
  const placeStories = useMemo(() => storiesOfPlace(stories, place.id), [place.id]);
  const fly = useCallback((cam?: Camera, duration?: number) => setGo((g) => ({ id: g.id + 1, cam, duration })), []);
  const lastCam = useRef<Camera | undefined>(state.cam);

  // The link follows the view (replace, not push; debounced: the camera changes many times a second).
  useEffect(() => {
    const timer = window.setTimeout(() => window.history.replaceState(null, '', writeState(state)), 400);
    return () => window.clearTimeout(timer);
  }, [state]);

  // The theme's tokens become CSS variables; the interface reads only these.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = theme.mode;
    for (const [k, v] of Object.entries(themeVars(theme))) if (v === null) root.style.removeProperty(k); else root.style.setProperty(k, v);
  }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const onCamera = useCallback((cam: Camera) => { lastCam.current = cam; setState((s) => ({ ...s, cam })); }, []);
  const onFeatures = useCallback((_by: Record<string, MapGeoJSONFeature[]>) => { /* the list view of a layer is the next step of the Core roadmap */ }, []);

  const openStep = (s: Story, i: number) => {
    const st = s.steps[i];
    setStep(i);
    setState((cur) => ({ ...cur, modules: (st.modules ?? s.modules).filter((id) => available.some((m) => m.id === id)) }));
    fly(stepCamera(st.cam), reducedMotion ? 0 : Math.max(1, st.duration) * 400);
  };
  const play = (s: Story) => { setStory(s); openStep(s, 0); };
  const leave = () => { setStory(null); fly(); };

  const switchPlace = (id: string) => {
    const next = initialCoreState(`?place=${id}&theme=${state.theme}`, places, placeIds, themeIds, allModules);
    setStory(null);
    setState({ ...next, lang: state.lang });
    fly(placeCamera(places[next.place]));
  };

  const topHud = (
    <header className="top-hud panel">
      <h1 className="title">{place.name[lang]}</h1>
      <label>{text(lang, 'shell.place')}{' '}
        <select value={state.place} onChange={(e) => switchPlace(e.target.value)}>
          {placeIds.filter((id: string) => places[id].visible !== false).map((id: string) => <option key={id} value={id}>{places[id].name[lang]}</option>)}
        </select>
      </label>
      <label>{text(lang, 'shell.theme')}{' '}
        <select value={state.theme} onChange={(e) => setState((s) => ({ ...s, theme: e.target.value }))}>
          {themeIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
      </label>
      <button type="button" className="chip" onClick={() => setState((s) => ({ ...s, lang: lang === 'ro' ? 'en' : 'ro' }))}>{text(lang, 'shell.otherLanguage')}</button>
    </header>
  );

  return (
    <Shell
      lang={lang}
      view="map"
      summary={`${place.name[lang]}: ${active.map((m) => m.title[lang]).join(', ')}`}
      reducedMotion={reducedMotion}
      layersOpen
      topHud={topHud}
      map={(
        <MapView
          place={place}
          theme={theme}
          modules={active}
          reducedMotion={reducedMotion}
          camera={state.cam}
          drift={!!story}
          label={text(lang, 'shell.map', { name: place.name[lang] })}
          onCameraChange={onCamera}
          onFeatures={onFeatures}
          onMap={setMapInst}
          go={go}
        />
      )}
      stories={story ? null : <StoryList stories={placeStories} lang={lang} onPlay={play} />}
      layers={(
        <LayerPanel
          available={available}
          activeIds={state.modules}
          inspectId={inspected?.id}
          place={place}
          theme={theme}
          lang={lang}
          onToggle={(mod, on) => setState((s) => ({ ...s, modules: toggleModule(s.modules, mod, allModules, on) }))}
          onInspect={setInspect}
        />
      )}
      inspector={inspected ? <MapLegend mod={inspected} place={place} theme={theme} lang={lang} extracted={dataDay(manifest?.[inspected.requires[0]], lang)} /> : null}
      storyHud={story ? (
        <PlayStory
          story={story}
          lang={lang}
          manifest={manifest}
          place={place}
          reducedMotion={reducedMotion}
          step={step}
          paused
          scroll
          onStep={(i) => openStep(story, i)}
          onScroll={(_progress, i) => { if (i !== step) openStep(story, i); }}
          onTogglePlay={() => openStep(story, Math.min(story.steps.length - 1, step + 1))}
          onExit={leave}
        />
      ) : null}
      timeControl={null}
      // The added tools (`?f=<name>`; nothing renders or loads without the flag), in the layer the map's overlays use.
      loading={<AdoptHost map={mapInst} lang={lang} place={place} modules={active} manifest={manifest} app={{ theme: state.theme, modules: state.modules, apply: (patch) => setState((s) => ({ ...s, ...patch })) }} />}
      dataView={null}
    />
  );
}
