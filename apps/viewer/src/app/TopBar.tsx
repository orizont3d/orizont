import { Suspense } from 'react';
import { places, placeIds } from '../core/config';
import { type OdModule } from '../core/module';
import { stories } from '../core/stories';
import { listedPlaces } from '../core/place-tree';
import { PanelTabs } from '../ui/SimplePanels';
import { PlaceSwitcher } from '../ui/PlaceSwitcher';
import { enabledFlags } from '../adopt/AdoptHost';
import { accountButtonOn } from '../adopt/conturi/gate';
import { PUBLIC } from '../core/public-build';
import { TOOLS_ON, AccountMenu } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';

// The public build built with VITE_ACCOUNTS_URL shows the account button to everyone (no `?f=conturi`; gate.ts,
// accountButtonOn). The public build offers the account button (a lazy chunk) only when it was built with the accounts
// service's address; without VITE_ACCOUNTS_URL it stays exactly as before, flag or not. Both build variables are read
// in place on purpose: the bundler then drops the button, the gate and the chunk from a public build without the
// service (the same reason as in ui/incubator-tools.ts).
import { clockLabel } from '../core/time';
import type { AppState, Theme } from '../core/types';
import { skyNote, sunLabel } from '../core/sun';
import { TopHud } from '../ui/TopHud';
import { StylePicker } from '../ui/StylePicker';
import { tierNow } from '../ui/style-levels';
import { SharePanel } from '../ui/SharePanel';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { useMapMode } from './use-map-mode';
import type { useStoryPlayback } from './use-story-playback';
import type { useTravel } from './use-travel';
import { SIMPLE } from './link-flags';
import { topBarMapMode } from '../core/mode-switch-flag';
import type { AppView } from './view';

interface TopBarProps {
  view: AppView;
  themes: Theme[];
  /** The temperature at the place and the moment, when the look shows it. */
  temperature: number | null;
  /** The active layers. */
  active: OdModule[];
  travel: ReturnType<typeof useTravel>;
  playback: ReturnType<typeof useStoryPlayback>;
  mode: ReturnType<typeof useMapMode>;
  onShellChange: (patch: Partial<AppState>) => void;
  goHome: () => void;
  pickPlace: (id: string) => void;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  setHelpOpen: (open: boolean) => void;
  /** The search box (app/SearchBox.tsx). */
  search: ReactNode;
}

/** The top bar wired to the app: the place, the theme, the time, the share and account menus, the modes. */
export function TopBar({ view, themes, temperature, active, travel, playback, mode, onShellChange, goHome, pickPlace, setPlay, setHelpOpen, search }: TopBarProps) {
  const { state, update, lang, place, theme, mapInst, story, play } = view;
  const { driving, setDriving, setRiding, walkOpen } = travel;
  const { onStopStory, onPlay } = playback;
  const { exportHold, liteSignals, lite, chooseMode } = mode;
  return (
        <TopHud
          lang={lang}
          state={state}
          place={place}
          places={placeIds.map((id) => places[id])}
          themes={themes}
          story={story}
          timeLabel={clockLabel(state.t, place.timezone) + (temperature !== null ? ` · ${temperature} °C` : '')}
          sunLabel={play ? '' : [sunLabel(place, state.t, lang), skyNote(place, state.t, theme.mode, lang)].filter(Boolean).join(' - ')}
          onChange={onShellChange}
          onHome={goHome}
          share={<SharePanel lang={lang} place={place.name[lang]} href={window.location.href} map={mapInst} gate={{ mods: active, place }} story={story ? { id: story.id, title: story.title[lang], day: story.day } : undefined} />}
          account={(import.meta.env.VITE_PUBLIC !== '1' || !!import.meta.env.VITE_ACCOUNTS_URL) && accountButtonOn({ publicBuild: import.meta.env.VITE_PUBLIC === '1', accountsUrl: import.meta.env.VITE_ACCOUNTS_URL as string | undefined }, enabledFlags()) ? <Suspense fallback={null}><AccountMenu lang={lang} place={place.id} map={mapInst} app={{ theme: state.theme, modules: state.modules, apply: update }} /></Suspense> : undefined}
          modes={PUBLIC ? undefined : {
            current: driving ? 'drive' : walkOpen ? 'walk' : story && play ? 'story' : 'explore',
            available: ['explore', ...(TOOLS_ON ? ['drive' as const] : []), ...(TOOLS_ON && place.walk && place.sources.walk ? ['walk' as const] : []), ...(stories.some((x) => x.place === place.id) ? ['story' as const] : [])],
            onMode: (md) => {
              if (md !== 'drive') setDriving(false);
              if (md !== 'walk' && state.walk) update({ walk: undefined });
              if (md !== 'story' && play) onStopStory();
              if (md === 'drive') { setRiding(false); setPlay(null); setDriving(true); }
              else if (md === 'walk') update({ walk: true });
              else if (md === 'story') { const s = story ?? stories.find((x) => x.place === place.id); if (s) onPlay(s); }
            },
          }}
          simple={SIMPLE}
          mapMode={topBarMapMode(exportHold || !liteSignals.webgl ? undefined : { lite, onMode: chooseMode })}
          onKeys={SIMPLE ? () => setHelpOpen(true) : undefined}
          stylePicker={SIMPLE && !state.home && !story && !state.story ? <StylePicker lang={lang} themes={themes} theme={state.theme} tier={tierNow()} onTheme={(id) => onShellChange({ theme: id })} /> : undefined}
          placeSwitch={SIMPLE ? <PlaceSwitcher lang={lang} place={place} places={listedPlaces(placeIds.map((id) => places[id]), place.id)} onPick={(id) => pickPlace(id)} /> : undefined}
          tabs={SIMPLE ? <PanelTabs lang={lang} where="top" timeLabel={clockLabel(state.t, place.timezone) + (temperature !== null ? ` · ${temperature} °C` : '')} layerCount={active.filter((m) => !m.helper).length} /> : undefined}
          search={search}
        />
  );
}
