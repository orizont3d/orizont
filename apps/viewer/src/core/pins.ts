// The visitor's pins, per place, kept in this browser only (localStorage, key `od:pins:<place>`): a convenience,
// never required. Nothing is sent anywhere; a private window or cleared storage starts empty. Read and written only
// with `?f=pini` (core/pins-flag.ts), and written only by a gesture (a pin added, renamed or removed). A pin is an
// annotation of kind "marker" (core/annotations: the same GeoJSON Feature, plain-text label, checked coordinates), so
// a later account or project file can take the same list as it is.
import { fromGeoJSON, toJSONString } from '@orizont3d/core/annotations/geojson';
import { cleanText, makeAnnotation, LIMITS, type Annotation } from '@orizont3d/core/annotations/model';

export type Pin = Annotation;
export const MAX_PINS = 50;
export const pinsKey = (place: string) => `od:pins:${place}`;

type Reader = Pick<Storage, 'getItem'>;
type Writer = Pick<Storage, 'setItem' | 'removeItem'>;
const local = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

/** The pins saved for a place; [] when there are none, the storage is blocked or the saved text is not valid. */
export function loadPins(place: string, store: Reader | null = local()): Pin[] {
  try {
    const raw = store?.getItem(pinsKey(place));
    if (!raw) return [];
    const r = fromGeoJSON(raw);
    return r.ok ? r.features.filter((f) => f.properties.kind === 'marker').slice(-MAX_PINS) : [];
  } catch { return []; }
}

/** True when saved. An empty list removes the key (nothing is left behind). */
export function savePins(place: string, pins: readonly Pin[], store: Writer | null = local()): boolean {
  try {
    if (!store) return false;
    if (pins.length === 0) store.removeItem(pinsKey(place)); else store.setItem(pinsKey(place), toJSONString(pins.slice(-MAX_PINS)));
    return true;
  } catch { return false; }
}

/** The list with a pin added at [lng, lat] (rounded to about 1 cm); the oldest dropped past MAX_PINS. */
export function withPin(pins: readonly Pin[], lng: number, lat: number, label = '', id?: string): Pin[] {
  const p = makeAnnotation('marker', { type: 'Point', coordinates: [lng, lat] }, { label }, id);
  return [...pins, p].slice(-MAX_PINS);
}

export const withoutPin = (pins: readonly Pin[], id: string): Pin[] => pins.filter((p) => p.id !== id);

export const renamed = (pins: readonly Pin[], id: string, label: string): Pin[] =>
  pins.map((p) => (p.id === id ? { ...p, properties: { ...p.properties, label: cleanText(label, LIMITS.label) } } : p));
