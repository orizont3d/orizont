// By default, a day's link (`?story=<id>`) opens the Map Stories examples' own story page, the same component, on a
// page of its own: the scene engine (@od/story-scene/scene/host, its own map, its Video) and the page
// (@orizont3d/maplibre-story/layout/story-page.js, story.html's script), called as story.html calls them. What is the
// app's own here is only how the story loads: its loading line, the story and place read from the app's content (the
// same files the examples' build writes, packages/story-scene/src/format.ts), the link (`&s=`, the language, the
// switches) and the way back to the app's list. Nothing of the app's own player is mounted (no map of the app, no
// PlayStory, ClipPreview or corner): the app's map is not made at all while a story is open (two WebGL maps never run
// together), and the list's link brings it back at the story's place.
import { mountScene } from '@od/story-scene/scene/host';
import { openStoryPage, type PagePlace, type PageStory } from '@orizont3d/maplibre-story/layout/story-page.js';
import { scenePlugs } from '@od/story-scene/page/scene-plugs';
import { pageOverrides, pagePlace, storyModules } from '@od/story-scene/page/place';
import { storyToPage } from '@od/story-scene/format';
import { getData } from '@orizont3d/data/get-data';
import { dataUrl, registerDataPaths } from '@orizont3d/data/data';
import type { Manifest } from '@orizont3d/data/manifest';
import '@orizont3d/maplibre-story/page.css';
import '@orizont3d/maplibre-story/layout/story.css';
import './story-page-header.css';
import { places, resolveTheme } from '../core/config';
import { storyById } from '../core/stories';
import { modules as allModules } from '../core/modules';
import { initialState } from '../core/initial-state';
import { ALL_STEPS, allStepsAsked } from '../core/all-steps';
import { storiesListLink } from '../core/from-story';
import { linkFlags } from '../core/story-flags';

const LOADING = { en: 'Loading the story', ro: 'Se încarcă povestea' };
const HEADER = { en: { brand: 'MapTheClouds Map Stories', back: 'Stories', label: 'Back to the stories' }, ro: { brand: 'MapTheClouds Map Stories', back: 'Povești', label: 'Înapoi la povești' } };
const FAILED = { en: 'The story did not open. Reload the page, or go back to the stories.', ro: 'Povestea nu s-a deschis. Reîncarcă pagina sau întoarce-te la povești.' };

/** The step the page opens on (from 0): the link's `s` (from 1, read as `step`) among the `shown` steps, else the first. */
export function storyPageStart(step: number | undefined, shown: number): number {
  return Math.min(Math.max(0, shown - 1), Math.max(0, step ?? 0));
}

/** The link the story page keeps: the story, its step (`s`, from 1), the language and the switches (another story's
 *  own switches left out: `own`, this story's, stay); the app's own map state (camera, theme, layers, time) is not the
 *  page's. */
export function storyPageLink(search: string, id: string, lang: 'en' | 'ro', step: number, own: readonly string[] = []): string {
  const q = new URLSearchParams();
  q.set('story', id);
  if (step > 0) q.set('s', String(step + 1));
  q.set('l', lang);
  for (const v of linkFlags(search, own)) q.append('f', v);
  // a dev build's every-step link stays as the reader moves (core/all-steps.ts; none in a public build)
  if (import.meta.env.VITE_PUBLIC !== '1' && allStepsAsked(search)) q.set(ALL_STEPS, '1');
  return `?${q.toString().replace(/%2C/g, ',')}`;
}

/** The step in the link, as both hosts write it: `s` from 1 (the app's) and the library's own `#step-N` (also from 1,
 *  the examples' too), which opens the page on its step without the flight from the first one. */
export function stepHash(step: number): string {
  return step > 0 ? `#step-${step + 1}` : '';
}

/** The app's header over the story page (the allowed difference: the header): the brand and the way back to the
 *  stories. The page sits under it (story-page-header.css); in the Video it steps aside. */
export function storyHeader(doc: Document, lang: 'en' | 'ro', back: string): HTMLElement {
  const t = HEADER[lang];
  const header = doc.createElement('header');
  header.className = 'oc-story-header';
  const a = doc.createElement('a');
  a.className = 'oc-story-back'; a.href = back; a.setAttribute('aria-label', t.label);
  const arrow = doc.createElement('span'); arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '\u2190';
  a.append(arrow, doc.createTextNode(` ${t.back}`));
  const brand = doc.createElement('span');
  brand.className = 'oc-story-brand'; brand.textContent = t.brand;
  header.append(a, brand);
  return header;
}

/** The way back ("← Stories"): the app at the story's place, its Stories list open, the story focused in it
 *  (core/from-story.ts storiesListLink, the one link of every way back to the stories); the story's own switches stay
 *  behind. */
export function storyPageBack(search: string, place: string, id?: string): string {
  return storiesListLink(search, place, id);
}

/** The story's switches missing from the link: the app reads its switches once, as it loads, as the examples' engine
 *  does, so they go into the link before anything else (one reload). */
export function missingFlags(search: string, raw: Record<string, unknown>): string[] {
  const have = new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim());
  const want = (Array.isArray(raw['x-flags']) ? raw['x-flags'] : []).filter((f): f is string => typeof f === 'string' && /^[a-z0-9-]+$/.test(f));
  return want.filter((f) => !have.includes(f));
}

/** True when the page's server has that sound file (a dev server answers an unknown path with the page itself). */
const isAudio = (src: string) => fetch(src, { method: 'HEAD' }).then((r) => r.ok && /^audio\//.test(r.headers.get('content-type') ?? ''), () => false);

/** Opens story `id` as the examples' page. False (and nothing touched) when the app has no file for it: the app then
 *  opens as before. */
export async function openStoryRoute(id: string): Promise<boolean> {
  const story = storyById(id);
  const file = story ? (await import('../core/content')).storySourceFiles[story.id] : undefined;
  const place = story ? places[story.place] : undefined;
  if (!story || !file || !place) return false;
  const s = initialState();
  const lang: 'en' | 'ro' = s.lang === 'ro' ? 'ro' : 'en';
  const back = storyPageBack(location.search, place.id, story.id);
  document.documentElement.lang = lang;
  const root = document.getElementById('root');
  const status = document.createElement('p');
  status.setAttribute('role', 'status'); status.textContent = LOADING[lang];
  Object.assign(status.style, { position: 'fixed', inset: '0', display: 'grid', placeItems: 'center', margin: '0', font: '16px system-ui, sans-serif' });
  root?.replaceChildren(status);
  const fail = (e: unknown) => {
    console.error(e);
    const a = document.createElement('a'); a.href = back; a.textContent = FAILED[lang];
    status.setAttribute('role', 'alert'); status.replaceChildren(a);
  };
  try {
    const manifest = await getData<Manifest>(dataUrl(`data/${place.id}/manifest.json`));
    if (manifest) registerDataPaths(place.id, manifest);
    const raw = storyToPage(file, { manifest, place, overrides: pageOverrides(place.id).steps?.[story.id] }) as unknown as PageStory;
    // the sound button only where the track is there (the tracks are not part of the repository)
    const track = (raw as { 'x-audio'?: { src?: string } })['x-audio']?.src;
    if (track && !(await isAudio(track))) delete (raw as { 'x-audio'?: unknown })['x-audio'];
    const flags = missingFlags(location.search, raw);
    if (flags.length) {
      const u = new URL(location.href); for (const f of flags) u.searchParams.append('f', f);
      location.replace(u.href);
      return true;
    }
    let theme = resolveTheme(place.defaultTheme);
    try { theme = resolveTheme(story.theme); } catch { /* the place's own */ }
    const layers: PagePlace = pagePlace(place, storyModules(story), allModules, theme);
    const title = (raw.title as Partial<Record<'en' | 'ro', string>> | undefined)?.[lang] ?? story.title[lang];
    document.title = `${title} \u00b7 Map story`;
    // the app's header (its brand and the way back), the page under it
    document.body.prepend(storyHeader(document, lang, back));
    document.documentElement.classList.add('oc-story-page');
    // the page's map, as story.html has it
    const mapEl = document.createElement('div');
    mapEl.id = 'map'; mapEl.className = 'map-stage';
    document.body.append(mapEl);
    // the steps a reader sees: the scene decides (the Video's and the checked ones, story-settings.js; every one on a
    // dev build's `?all-steps=1`), the page shows the same ones
    const allSteps = import.meta.env.VITE_PUBLIC !== '1' && allStepsAsked(location.search);
    const scene = await mountScene(mapEl, { id: story.id, lang, allSteps });
    // the link's step (`s`, from 1, among the steps shown) as the library's own `#step-N`: the page opens on it as the
    // examples' does
    const start = storyPageStart(s.step, scene.story.steps.length);
    history.replaceState(history.state, '', storyPageLink(location.search, story.id, lang, start, story.flags) + stepHash(start));
    // the way back is the header's (above), the page shows none of its own; the scene's plugs as the examples pass them
    const page = await openStoryPage({ scene, raw, place: layers, lang, backHref: false, ...scenePlugs });
    status.remove();
    // the step in the link as the reader moves (the library has written its #step-N just before)
    page.player.on('step', (e) => history.replaceState(history.state, '', storyPageLink(location.search, story.id, lang, e.index, story.flags) + stepHash(e.index)));
  } catch (e) { fail(e); }
  return true;
}
