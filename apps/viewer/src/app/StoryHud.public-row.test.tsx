// @vitest-environment happy-dom
// In the public build one click on the thumbnail's Play, or on the row's title and sentence, opens the story as the
// place card's Play does: Story at step 1, the Story / Video corner, the list out of the way; Escape (the page's exit)
// puts the focus back on the button that was used. The app's own wiring (the list, the playback, the HUD); only the
// two heavy views are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

vi.hoisted(() => { vi.stubEnv('VITE_PUBLIC', '1'); });
const seen: { clip?: Record<string, unknown>; page?: Record<string, unknown> } = {};
vi.mock('./lazy-views', async (orig) => ({
  ...(await orig<typeof import('./lazy-views')>()),
  ClipPreview: (p: Record<string, unknown>) => { seen.clip = p; return <div className="clip-stand-in" />; },
  PlayStory: (p: Record<string, unknown>) => { seen.page = p; return <aside className="play-story" />; },
}));

import { StoryHud } from './StoryHud';
import { StoryList } from './SidePanels';
import { useStoryPlayback } from './use-story-playback';
import { places, resolveTheme } from '../core/config';
import { stories } from '../core/stories';
import { fxDefaults } from '../core/fx';
import { resetPanels } from '../core/ui-simple';
import { PUBLIC } from '../core/public-build';
import type { AppState } from '../core/types';
import type { PlayState } from '../ui/PlayStory';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
beforeEach(() => { resetPanels(''); try { localStorage.clear(); } catch { /* none */ } seen.clip = seen.page = undefined; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; document.querySelectorAll('.play-corner').forEach((el) => el.remove()); });

const noop = () => {};
const goTo = vi.fn();
const listed = stories.filter((s) => s.day > 0 && s.steps.length > 2 && !s.film && !(s as { variantOf?: string }).variantOf);
const story = listed[0];
const place = places[story.place];
const theme = resolveTheme(place.defaultTheme);

/** The app's piece for a story, as App.tsx wires it: the list while no story plays, the HUD while one does. */
function Harness(): ReactElement {
  const [state, setState] = useState<AppState>({ place: place.id, theme: place.defaultTheme, modules: [], cam: { lng: 0, lat: 0, zoom: 12, bearing: 0, pitch: 0 }, t: new Date('2026-06-21T12:00:00Z').toISOString(), view: 'map' } as unknown as AppState);
  const [play, setPlay] = useState<PlayState | null>(null);
  const update = (patch: Partial<AppState>) => setState((s) => ({ ...s, ...patch }));
  const open = state.story === story.id ? story : undefined;
  const clipView = !!(open && play && !play.paused && state.mode !== 'slides');
  const playback = useStoryPlayback({ state, setState, update, goTo, place, reducedMotion: true, story: open, play, setPlay, clipView, stopClock: noop, runClock: noop, setEpochRun: noop, runEpochs: noop, unlock: noop, markPlayed: noop, setMapLocked: noop, setStepLook: noop, setStepZoom: noop } as never);
  const view = { state, update, goTo, lang: 'en', place, theme, looks: fxDefaults(theme), mapInst: null, manifest: null, reducedMotion: true, story: open, play };
  return (
    <>
      {!(open && play) && <StoryList state={state} lang="en" place={place} theme={theme} outline={null} unlocked={new Set()} played={new Set()} story={open} play={play} playback={playback} onToggle={noop} />}
      {open && play && <StoryHud view={view as never} story={open} play={play} playback={playback} setPlay={setPlay} playCut={null} playPitch={false} still={false} coverStill={false} clipView={clipView} mapLocked={false} setMapLocked={noop} terrainBase={undefined} realSky={false} fxSrc={[]} />}
    </>
  );
}

async function mount() {
  host = document.createElement('div'); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<Harness />); });
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });
const corner = () => document.querySelector<HTMLElement>('.play-corner');
const modeButton = (name: 'Story' | 'Video') => [...(corner()?.querySelectorAll<HTMLButtonElement>('.play-corner-modes button') ?? [])].find((b) => b.textContent === name);
const click = async (sel: string) => { await act(async () => { host!.querySelector<HTMLButtonElement>(sel)!.click(); }); await flush(); };

describe('public: one click on a story in the list opens it', () => {
  it('runs as the public build', () => { expect(PUBLIC).toBe(true); });

  for (const [what, sel] of [['the thumbnail\'s Play', `[data-play="${story.id}"]`], ['the row\'s title and sentence', `[data-row="${story.id}"]`]] as const) {
    it(`${what}: Story at step 1 with its Story / Video corner, the list gone; Escape puts the focus back on it`, async () => {
      await mount();
      await click(sel);
      expect(seen.page).toBeTruthy();
      expect(seen.page!.step).toBe(0);
      expect(host!.querySelector('.clip-stand-in')).toBeNull();
      expect(corner()).not.toBeNull();
      expect(modeButton('Story')?.getAttribute('aria-pressed')).toBe('true');
      expect(modeButton('Video')).toBeTruthy();
      expect(host!.querySelector(`[data-play="${story.id}"]`)).toBeNull();
      // Escape in Story is the page's exit: the story closes, the list is back, the focus on the button used
      await act(async () => { (seen.page!.onExit as () => void)(); });
      await flush();
      await frame();
      expect(corner()).toBeNull();
      expect(document.activeElement).toBe(host!.querySelector(sel));
    });
  }
});
