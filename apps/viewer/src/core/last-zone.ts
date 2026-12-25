// The last zone seen on this browser, so a plain visit opens there, as a map site does. Kept ONLY in this browser's
// storage (no server, no cookie, nothing sent), and only with `?f=glob-f2` (core/globe-f2-flag.ts): the place, its
// theme and the camera. Storage may be off (a private window): then nothing is kept and nothing breaks. A stored
// value that no longer fits (an unknown place, a broken camera) reads as null.
import type { Camera } from './types';

export const LAST_ZONE_KEY = 'od-last-zone';
export interface LastZone { place: string; theme?: string; cam?: Camera }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A camera a map can take: every value a finite number, inside the globe and the map's zoom and pitch range. */
export function validCamera(c: unknown): c is Camera {
  const k = c as Camera | null;
  return !!k && fin(k.lng) && fin(k.lat) && fin(k.zoom) && fin(k.bearing) && fin(k.pitch) && Math.abs(k.lng) <= 180 && Math.abs(k.lat) <= 90 && k.zoom >= 0 && k.zoom <= 24 && k.pitch >= 0 && k.pitch <= 85;
}

/** The stored zone when its place is one the build may open (`known`), else null. A theme or camera that does not fit is dropped. */
export function readLastZone(known: (place: string) => boolean, knownTheme: (theme: string) => boolean = () => true, storage: Pick<Storage, 'getItem'> | null = safe()): LastZone | null {
  try {
    const raw = storage?.getItem(LAST_ZONE_KEY);
    if (!raw) return null;
    const z = JSON.parse(raw) as LastZone | null;
    if (!z || typeof z.place !== 'string' || !known(z.place)) return null;
    const out: LastZone = { place: z.place };
    if (typeof z.theme === 'string' && knownTheme(z.theme)) out.theme = z.theme;
    if (validCamera(z.cam)) out.cam = { lng: z.cam.lng, lat: z.cam.lat, zoom: z.cam.zoom, bearing: z.cam.bearing, pitch: z.cam.pitch };
    return out;
  } catch { return null; }
}
export function saveLastZone(zone: LastZone, storage: Pick<Storage, 'setItem'> | null = safe()): void {
  try { storage?.setItem(LAST_ZONE_KEY, JSON.stringify({ place: zone.place, theme: zone.theme, cam: validCamera(zone.cam) ? zone.cam : undefined })); } catch { /* storage off */ }
}
export function clearLastZone(storage: Pick<Storage, 'removeItem'> | null = safe()): void {
  try { storage?.removeItem(LAST_ZONE_KEY); } catch { /* storage off */ }
}
function safe(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
