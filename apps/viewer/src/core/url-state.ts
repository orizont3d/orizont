// The whole view lives in the URL (docs/ARCHITECTURE.md, section 3), so any post can be reproduced from its link.
import { parseCards, parseFormat } from './series-cards';
import { formatWidgets, parseWidgets } from './screen-widgets';
import type { AppState, Camera } from './types';
import { readGo } from './try-link';
import { readQ } from './search-link';
import { simpleUiOn } from './ui-simple';
import { PUBLIC } from './public-build';
import { locOn } from './loc-flag';
import { formatLoc, parseLoc } from './loc-link';

const CAM_DECIMALS = [5, 5, 2, 0, 0];

export function readState(search: string, defaults: { place: string; theme: string }): AppState {
  const q = new URLSearchParams(search);
  const state: AppState = {
    place: q.get('place') || defaults.place,
    theme: q.get('theme') || defaults.theme,
    modules: (q.get('m') || '').split(',').filter(Boolean),
    view: q.get('view') === 'list' ? 'list' : 'map',
  };
  const cam = q.get('cam')?.split(',').map(Number);
  if (cam && cam.length === 5 && cam.every((n) => Number.isFinite(n))) {
    const [lng, lat, zoom, bearing, pitch] = cam;
    state.cam = { lng, lat, zoom, bearing, pitch };
  }
  if (q.get('t')) state.t = q.get('t')!;
  if (q.get('sel')) state.sel = q.get('sel')!;
  // The launch's "Try it" link (core/try-link.ts): a name to fly to once the place's names are loaded.
  const go = readGo(q.get('go'));
  if (go) state.go = go;
  // The "Try it" link with a question or a street (core/search-link.ts)
  const qq = readQ(q.get('q'));
  if (qq) state.q = qq;
  if (q.get('story')) state.story = q.get('story')!;
  // A tour link names a place: the story is the generated 30-day tour of that place.
  if (q.get('tour')) { state.story = `tour-${q.get('tour')}`; state.place = q.get('tour')!; }
  // No place, no story: the start screen.
  if (!q.get('place') && !q.get('story') && !q.get('tour')) state.home = true;
  if (locOn(search)) { const loc = parseLoc(q.get('loc')); if (loc) state.loc = loc; }
  if (q.get('l') === 'ro' || q.get('l') === 'en') state.lang = q.get('l') as 'ro' | 'en';
  if (q.get('p') === '1') state.photo = true;
  if (q.get('only') === 'map') state.bare = true;
  // The global view's switch on the start globe; only `global=1` turns it on (the same test as core/live-source.ts
  // globalViewOn).
  if (q.get('global') === '1') state.global = true;
  if (q.get('plan') === '1') state.plan = true;
  if (q.get('walk') === '1') state.walk = true;
  // `ui=` carries the screen instruments and, as the token `full`, the full interface during a tour (`ui=full`,
  // `ui=full,compass`).
  const uiTokens = (q.get('ui') ?? '').split(',');
  if (uiTokens.includes('full')) state.uiFull = true;
  const ui = parseWidgets(q.get('ui') === null ? null : uiTokens.filter((x) => x !== 'full').join(','));
  if (ui) state.ui = ui;
  // The slides (Present) are not in the public build; a link that asks for them plays the story as usual. The link may
  // also carry the map's own `mode=2d|3d` (core/lite-mode.ts); every value is looked at.
  const storyMode = q.getAll('mode').find((v) => v === 'scroll' || (v === 'slides' && !PUBLIC));
  if (storyMode) state.mode = storyMode as 'scroll' | 'slides';
  // The start's moment, UTC; a trailing Z says so too.
  const w = (q.get('w') ?? '').replace(/Z$/, '');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(w)) state.when = w;
  if (q.get('s') && Number.isInteger(Number(q.get('s'))) && Number(q.get('s')) > 0) state.step = Number(q.get('s')) - 1;
  if (q.get('e') && Number.isFinite(Number(q.get('e')))) state.epoch = Number(q.get('e'));
  const split = (q.get('split') ?? '').split(',').map(Number);
  if (split.length === 2 && split.every((n) => Number.isInteger(n) && n > 1000) && split[0] !== split[1]) state.split = [split[0], split[1]];
  if (q.get('v')) state.variant = Object.fromEntries(q.get('v')!.split(',').map((pair) => pair.split(':')).filter((kv) => kv.length === 2 && kv[0] && kv[1]) as [string, string][]);
  if (q.get('proj') === 'globe' || q.get('proj') === 'mercator') state.projection = q.get('proj') as 'globe' | 'mercator';
  const cards = parseCards(q.get('card'));
  if (cards.length) state.cards = cards;
  const format = parseFormat(q.get('fmt'));
  if (format) state.format = format;
  return state;
}

export function formatCamera(cam: Camera): string {
  return [cam.lng, cam.lat, cam.zoom, cam.bearing, cam.pitch].map((v, i) => v.toFixed(CAM_DECIMALS[i])).join(',');
}

/** The start page's switches the link keeps as they came (read by the scene, not part of the state). */
export const KEEP_ON_START = ['space', 'still', 'nightclouds', 'halo'] as const;

export function writeState(state: AppState): string {
  const q = new URLSearchParams();
  if (state.home) {
    const now = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    // The simple interface opens a plain visit on Manhattan (core/initial-state.ts plainVisit), so the globe says so
    // in its link (`home=1`): a reload after "Back to the globe" stays on the globe. The old layout's flag
    // (`f=ui-vechi`) stays too, or the reload would switch the layout.
    if (simpleUiOn(now ? `?${now.toString()}` : '')) q.set('home', '1');
    const f = now?.get('f');
    if (f) q.set('f', f);
    if (state.loc) q.set('loc', formatLoc(state.loc));
    if (state.lang) q.set('l', state.lang);
    if (state.when) q.set('w', state.when);
    if (state.bare) q.set('only', 'map');
    if (state.uiFull) q.set('ui', 'full');
    if (state.global) q.set('global', '1');
    // The start's own switches stay in the link when it is rewritten: the space layer's debugging switch, still,
    // nightclouds, halo.
    for (const k of KEEP_ON_START) { const v = now?.get(k); if (v) q.set(k, v); }
    for (const v of now?.getAll('mode') ?? []) if (v === '2d' || v === '3d') q.set('mode', v);
    const s = q.toString().replace(/%2C/g, ',');
    return s ? `?${s}` : (typeof window !== 'undefined' ? window.location.pathname : '/');
  }
  q.set('place', state.place);
  q.set('theme', state.theme);
  if (state.modules.length) q.set('m', state.modules.join(','));
  if (state.cam) q.set('cam', formatCamera(state.cam));
  if (state.t) q.set('t', state.t);
  if (state.sel) q.set('sel', state.sel);
  if (state.loc) q.set('loc', formatLoc(state.loc));
  if (state.go) q.set('go', state.go);
  if (state.q) q.set('q', state.q);
  if (state.story && state.story.startsWith('tour-')) q.set('tour', state.story.slice(5));
  else if (state.story) q.set('story', state.story);
  if (state.lang) q.set('l', state.lang);
  if (state.view === 'list') q.set('view', 'list');
  if (state.photo) q.set('p', '1');
  if (state.plan) q.set('plan', '1');
  if (state.walk) q.set('walk', '1');
  if (state.ui || state.uiFull) q.set('ui', [...(state.uiFull ? ['full'] : []), ...(state.ui ? [formatWidgets(state.ui)] : [])].join(','));
  if (state.mode) q.set('mode', state.mode);
  if (state.step) q.set('s', String(state.step + 1));
  if (state.epoch !== undefined) q.set('e', String(state.epoch));
  if (state.split) q.set('split', state.split.join(','));
  if (state.variant && Object.keys(state.variant).length) q.set('v', Object.entries(state.variant).map(([k, v]) => `${k}:${v}`).join(','));
  if (state.projection) q.set('proj', state.projection);
  if (state.cards?.length) q.set('card', state.cards.join(','));
  if (state.format) q.set('fmt', state.format);
  // `f`, the adopted features switched on (adopt/flags.ts), so a shared or reloaded link keeps its tools; `userdata`
  // (your data switched on) and `data`. `lo`, the drawing order of the modules (`?f=editor-harta`,
  // ui/useModuleOrder.ts). `shared`, the id of a shared project (adopt/conturi/SharedPage.tsx), so the read-only card
  // stays on reload. `renderer` (webgl / webgpu), read when a WebGPU renderer is made, long after the rewrite; `tiles`
  // and `tiles-*`, the 3D Tiles set of the link (three/gpu/layer-spec.ts tilesSpecFromQuery).
  if (typeof window !== 'undefined') {
    const cur = new URLSearchParams(window.location.search);
    for (const k of ['splat', 'at', 'up', 'tune', 'preset', 'stats', 'caption', 'frame', 'from', 'to', 'fold', 'userdata', 'data', 'lo', 'shared', 'renderer', 'tiles', 'tiles-source', 'tiles-license', 'tiles-tier', 'tiles-link', 'tiles-attribution', 'tiles-at']) { const v = cur.get(k); if (v) q.set(k, v); }
    // The map's `mode=2d|3d` from the link stays in it (beside the story's own mode).
    for (const v of cur.getAll('mode')) if (v === '2d' || v === '3d') q.append('mode', v);
    // The feature switches (`f`, e.g. f=zi20-tabla for the hex board) were lost at the first rewrite, so the board
    // never mounted from a shared link; kept as they came (every value, in order).
    for (const v of cur.getAll('f')) if (v) q.append('f', v);
    // A map sample shared by link (`s=g1.<encoded>`, adopt/galerie-mostre/codec.ts) is not a story step: it stays for the
    // gallery, which opens and reads it once its chunk is loaded.
    const sample = cur.get('s');
    if (sample?.startsWith('g1.') && !q.has('s')) q.set('s', sample);
  }
  // URLSearchParams escapes , : and / - they are safe in a query string, so keep shared links readable.
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
}
