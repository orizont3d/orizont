// The pure parts of the Orizont entry (AppCore.tsx): what the first state is, which stories a place has, where a
// story step looks. No DOM and no map, so they are tested on their own.
import type { OdModule } from './module';
import { availableModules, openingModule } from './module';
import type { Story } from './stories';
import type { AppState, Camera, Lang, Place } from './types';
import { readState } from './url-state';

/** The preferred theme when the link names none: `civic` when it exists, else the first one. */
export function defaultTheme(themeIds: string[]): string {
  return themeIds.includes('civic') ? 'civic' : themeIds[0] ?? '';
}

/** The first state from the link: the place and theme from it (or the first place and the default theme), the layers it names
 *  that this place offers, else the place's opening layer. A place the link names but that does not exist falls back to the first. */
export function initialCoreState(search: string, places: Record<string, Place>, placeIds: string[], themeIds: string[], all: Record<string, OdModule>): AppState {
  const first = placeIds.find((id) => places[id]?.visible !== false) ?? placeIds[0] ?? '';
  const s = readState(search, { place: first, theme: defaultTheme(themeIds) });
  const place = places[s.place] ? s.place : first;
  const theme = themeIds.includes(s.theme) ? s.theme : defaultTheme(themeIds);
  const offered = places[place] ? availableModules(all, places[place]) : [];
  const named = s.modules.filter((id) => offered.some((m) => m.id === id));
  return { ...s, place, theme, modules: named.length ? named : openingModule(offered) };
}

/** The place's own camera: its centre with its default zoom, pitch and bearing. */
export function placeCamera(place: Place): Camera {
  return { lng: place.center[0], lat: place.center[1], zoom: place.camera.zoom, pitch: place.camera.pitch, bearing: place.camera.bearing };
}

/** A story step's camera ([lng, lat, zoom, bearing, pitch]) as a Camera. */
export function stepCamera(cam: Story['steps'][number]['cam']): Camera {
  const [lng, lat, zoom, bearing, pitch] = cam;
  return { lng, lat, zoom, bearing: bearing ?? 0, pitch: pitch ?? 0 };
}

/** The stories of one place, in file order of their number. */
export function storiesOfPlace(stories: Story[], placeId: string): Story[] {
  return stories.filter((s) => s.place === placeId);
}

/** The UI language: the link's, else the browser's, Romanian or English. */
export function coreLang(state: Pick<AppState, 'lang'>, navigatorLanguage: string | undefined): Lang {
  return state.lang ?? (navigatorLanguage?.toLowerCase().startsWith('ro') ? 'ro' : 'en');
}
