// The 2D / 3D switch in the top bar (ui/ModeSwitch.tsx via ui/TopHud.tsx) shows only for a visit that asks for it with
// `?f=mod-2d` (alone, repeated or in a comma list), or when MODE_SWITCH_DEFAULT is true. The links `?mode=2d` and
// `?lite=1` work either way, and a map that is in 2D keeps the switch in its notice (ui/LiteNotice.tsx), so a visitor
// in 2D always has the way back to 3D by keyboard.
import { firstLink, type MapMode } from './lite-mode';

export const MODE_SWITCH_FLAG_ID = 'mod-2d';

export const MODE_SWITCH_DEFAULT = true;

/** True when the top bar shows the 2D / 3D switch for this link. */
export function modeSwitchOn(search: string, byDefault: boolean = MODE_SWITCH_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(MODE_SWITCH_FLAG_ID);
}

/** Read once at load, before the app rewrites the link. */
export const MODE_SWITCH_ON = modeSwitchOn(firstLink());

/** What the top bar gets: the switch's props with the flag on, nothing without it. */
export function topBarMapMode<T extends { lite: boolean; onMode: (mode: MapMode) => void }>(mapMode: T | undefined, on: boolean = MODE_SWITCH_ON): T | undefined {
  return on ? mapMode : undefined;
}
