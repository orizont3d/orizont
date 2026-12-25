// The app's first state, from the link: a story-only link opens on its first step (and plays its tour), the start screen
// looks at the whole Earth, unknown places and themes fall back, and the modules are those the place offers.
import { places, themeIds } from './config';
import { activeModules, availableModules, openingModule } from './module';
import { modules as allModules } from './modules';
import { storyById } from './stories';
import { readState } from './url-state';
import { simpleUiOn } from './ui-simple';
import type { AppState, Camera } from './types';
import { PUBLIC } from './public-build';
import { globeF2On } from './globe-f2-flag';
import { readLastZone } from './last-zone';
import { isListedCity } from './place-tree';
import { isLocId, locFromId, placeAt } from './loc-id';
import { locOn } from './loc-flag';
import { readChosenStyle, startTheme } from './chosen-style';

// The free public app opens on Manhattan; Cluj-Napoca and the Romanian cities open from their links. The public build
// ships Manhattan and Cluj-Napoca; its default place is Cluj-Napoca (a link without a place never reads a place the
// build lacks: that was the black preview).
export const DEFAULT_PLACE = PUBLIC ? 'cluj-napoca' : 'manhattan';
// The public repository holds one place, its example (Manhattan): where the default place is not in the catalog, the
// first place that is opens instead
const startPlace = (): string => (places[DEFAULT_PLACE] ? DEFAULT_PLACE : Object.keys(places)[0] ?? DEFAULT_PLACE);

/** Whether a link is a plain visit. The private simple interface opens it on DEFAULT_PLACE's map; the public build
 *  opens it on the globe with its two places. */
export function plainVisit(search: string): boolean {
  const q = new URLSearchParams(search);
  return !q.get('place') && !q.get('story') && !q.get('tour') && !q.has('home') && !q.has('w') && !q.has('only') && !q.has('space');
}
/** Whether a plain visit opens on the default place's map: the private simple interface does; the public build opens
 *  the globe, and a link with a place, a story or `home=1` is never a plain visit. */
export const plainVisitOpensMap = (search: string, isPublic: boolean = PUBLIC): boolean => !isPublic && simpleUiOn(search) && plainVisit(search);
// The Atlantic in the middle, Manhattan left of centre and Cluj up to the right, both well in frame.
export const GLOBE_VIEW: Camera = { lng: -32, lat: 25, zoom: 1.7, bearing: 0, pitch: 0 };
// A short link (story only) is the one shared in a post: it plays the tour, as the post promised.
let fromStoryLink = false;
/** The app was opened from a story-only link (read once the state is made). */
export const openedFromStoryLink = () => fromStoryLink;

export function initialState(): AppState {
  const s = readState(window.location.search, { place: startPlace(), theme: places[startPlace()].defaultTheme });
  // A link that names only a story (no m= / cam=) opens on the story's first step, like Explore.
  const story = storyById(s.story);
  if (story && !s.modules.length) {
    fromStoryLink = true;
    const first = story.steps[Math.min(s.step ?? 0, story.steps.length - 1)];
    const [lng, lat, zoom, bearing, pitch] = first.cam;
    Object.assign(s, { place: first.place ?? story.place, theme: first.theme ?? story.theme, modules: [...(first.modules ?? story.modules)], t: s.t ?? first.t ?? story.t, projection: first.projection ?? story.projection });
    if (!s.cam) s.cam = { lng, lat, zoom, bearing, pitch };
  }
  // The style the reader chose in the Style picker (core/chosen-style.ts, od-style), unless the link names a theme or
  // a story (its own look)
  if (!s.story) s.theme = startTheme(window.location.search, s.theme, null, readChosenStyle((t) => themeIds.includes(t)));
  const search = window.location.search;
  if (s.home && !s.loc && globeF2On(search) && plainVisit(search)) {
    const zone = readLastZone((id) => !!places[id] && (!PUBLIC || isListedCity(places[id])), (t) => themeIds.includes(t));
    if (zone) Object.assign(s, { home: false, place: zone.place, theme: zone.theme ?? places[zone.place].defaultTheme, modules: [], ...(zone.cam ? { cam: zone.cam } : {}) });
  }
  // A point outside every place stays in the state with the start screen; M4 opens its synthetic place from there
  // (app/loc-view.tsx LocWatch, lazy: the first screen carries no code of it). A reloaded link of such a place
  // (`place=loc-...`) is read back as its point; its story, made in the browser, is not in the link: it is made
  // again.
  if (isLocId(s.place)) {
    const at = locOn(search) ? locFromId(s.place) : null;
    if (at && !s.loc) s.loc = at;
    if (s.story?.startsWith('mine-loc-')) { delete s.story; delete s.step; }
    if (at) { s.home = true; delete s.cam; } else s.place = startPlace();
  }
  if (s.loc && s.home) {
    const hit = placeAt(s.loc, Object.values(places));
    if (hit) { Object.assign(s, { home: false, place: hit.id, theme: hit.defaultTheme, modules: [] }); delete s.loc; }
  }
  // The start screen looks at the whole Earth, with Europe and the Atlantic in view.
  if (s.home && !s.loc && plainVisitOpensMap(window.location.search)) {
    s.home = false;
    s.place = startPlace();
    s.theme = places[startPlace()].defaultTheme;
  }
  if (s.home) { s.projection = 'globe'; s.theme = 'noapte'; s.modules = []; if (!s.cam) s.cam = GLOBE_VIEW; }
  if (!places[s.place]) s.place = startPlace();
  if (!themeIds.includes(s.theme)) s.theme = places[s.place].defaultTheme;
  const offered = availableModules(allModules, places[s.place]).map((m) => m.id);
  // A story's own modules need not be offered in the place's panel
  // (story-only, modules/README.md); they stay when the place can draw them. A plain link keeps only the offered ones.
  const kept = s.story ? activeModules(s.modules, allModules, places[s.place]).map((m) => m.id) : offered;
  s.modules = s.modules.filter((id) => kept.includes(id));
  // A place opened without a story and without a module list in its link opens with its 3D buildings (core/module.ts
  // openingModule, as a pick on the globe does), its last zone and a `loc=` point's place too. A link's own list
  // (`m=`) wins; a story keeps its own modules.
  if (!s.home && !s.story && !new URLSearchParams(search).has('m')) s.modules = openingModule(availableModules(allModules, places[s.place]));
  return s;
}
