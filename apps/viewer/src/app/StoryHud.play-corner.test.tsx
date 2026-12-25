// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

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
import { getPanels, isOpen, resetPanels } from '../core/ui-simple';
import { readLastStory } from '../core/last-story';
import type { AppState } from '../core/types';
import type { PlayState } from '../ui/PlayStory';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
beforeEach(() => { resetPanels(''); try { localStorage.clear(); } catch { /* none */ } seen.clip = seen.page = undefined; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; document.querySelectorAll('.play-corner').forEach((el) => el.remove()); });

const noop = () => {};
const goTo = vi.fn();
const story = stories.find((s) => s.day > 0 && s.steps.length > 2 && !s.film && !(s as { variantOf?: string }).variantOf)!;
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
const corner = () => document.querySelector<HTMLElement>('.play-corner');
const exitButton = () => corner()?.querySelector<HTMLButtonElement>('.play-corner-exit') ?? null;
const modeButton = (name: 'Story' | 'Video') => [...(corner()?.querySelectorAll<HTMLButtonElement>('.play-corner-modes button') ?? [])].find((b) => b.textContent === name)!;
/** A keyboard press on a focused button: Enter activates a native button (the browser's own click). */
const press = async (b: HTMLButtonElement) => { b.focus(); expect(document.activeElement).toBe(b); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await act(async () => { b.click(); }); await flush(); };
const playInList = async () => { await act(async () => { host!.querySelector<HTMLButtonElement>(`[data-play="${story.id}"]`)!.click(); }); await flush(); };

describe('note 5: Play opens Story, the switch goes to Video and back', () => {
  it('Play in the list opens Story (the page, no clip); Video and back by the keyboard', async () => {
    await mount();
    await playInList();
    expect(seen.page).toBeTruthy();
    expect(host!.querySelector('.clip-stand-in')).toBeNull();
    expect(modeButton('Story').getAttribute('aria-pressed')).toBe('true');
    expect(modeButton('Video').getAttribute('aria-pressed')).toBe('false');
    await press(modeButton('Video'));
    expect(host!.querySelector('.clip-stand-in')).not.toBeNull();
    expect(modeButton('Video').getAttribute('aria-pressed')).toBe('true');
    await press(modeButton('Story'));
    expect(host!.querySelector('.clip-stand-in')).toBeNull();
    expect(modeButton('Story').getAttribute('aria-pressed')).toBe('true');
    // the switch is a named group of two real buttons, in the tab order after "Map"
    const group = corner()!.querySelector('.play-corner-modes')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBeTruthy();
    const order = [...corner()!.querySelectorAll('button')].map((b) => b.textContent);
    expect(order).toEqual(['Map: Back to the map', 'Story', 'Video']);
  });
});

describe('note 17: one way out, the same corner in both modes', () => {
  it('the "Map" button is there in Story and in Video, at the top left, with its tooltip and key', async () => {
    await mount();
    await playInList();
    for (const mode of ['Story', 'Video'] as const) {
      if (mode === 'Video') await press(modeButton('Video'));
      const b = exitButton()!;
      expect(b, mode).not.toBeNull();
      expect(b.title).toBe('Back to the map (Esc)');
      expect(b.getAttribute('aria-keyshortcuts')).toBe('Escape');
      expect(b.textContent).toMatch(/^Map/);
      expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(corner()!.parentElement).toBe(document.body);
    }
  });

  const ways: [string, 'Story' | 'Video', () => void][] = [
    ['the "Map" button in Story', 'Story', () => exitButton()!.click()],
    ['Escape in Story (the page\'s exit)', 'Story', () => (seen.page!.onExit as () => void)()],
    ['the "Map" button in Video', 'Video', () => exitButton()!.click()],
    ['Escape in Video (the clip\'s Escape)', 'Video', () => (seen.clip!.onPause as () => void)()],
  ];
  for (const [name, mode, leave] of ways) {
    it(`${name}: the story closes, the camera goes to the place's view, the list is open on the story left`, async () => {
      await mount();
      await playInList();
      if (mode === 'Video') await press(modeButton('Video'));
      goTo.mockClear();
      await act(async () => { leave(); });
      await flush();
      expect(corner()).toBeNull();
      expect(goTo).toHaveBeenCalledWith();
      expect(isOpen(getPanels(), 'stories')).toBe(true);
      expect(readLastStory()).toBe(story.id);
      const row = host!.querySelector<HTMLElement>('li[aria-current="true"]');
      expect(row?.dataset.story).toBe(story.id);
      expect(row?.dataset.last).toBe('true');
    });
  }
});
