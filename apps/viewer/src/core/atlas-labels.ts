// What an atlas plate writes on a world map, for the projection morph (ui/clip-overlay/projection-atlas-draw.ts): the
// five key circles and their names, the oceans' names, the graticule's ticks on the frame. Data and the collision rule
// only; pure. Every label is anchored at a geographic point and goes through the morph's own functions, so it moves
// with the map.
import type { Line } from '@orizont3d/core/projection-morph';

type Lang = 'en' | 'ro';
type T = Record<Lang, string>;

/** The obliquity of the ecliptic, degrees: the latitude of the tropics; the polar circles stand at 90 minus it. The
 *  mean obliquity is 23 deg 26' 21.406" at J2000.0 (IAU 2006) and falls by about 46.8" a century, so about 23.436 deg
 *  in 2026; rounded here to the hundredth. The one place this number is written. */
export const OBLIQUITY_DEG = 23.44;
/** The polar circles' latitude, degrees (66.56). */
export const POLAR_CIRCLE_DEG = 90 - OBLIQUITY_DEG;

/** The key circles, in the order they claim room: the latitude, the name, and the longitude its name is set at (over
 *  open water where there is some; the first two inside the cap the clip's globe shows, so they ride onto it). */
export const KEY_CIRCLES: readonly { id: string; lat: number; lng: number; name: T }[] = [
  { id: 'equator', lat: 0, lng: -5, name: { en: 'Equator', ro: 'Ecuator' } },
  { id: 'cancer', lat: OBLIQUITY_DEG, lng: -35, name: { en: 'Tropic of Cancer', ro: 'Tropicul Racului' } },
  { id: 'capricorn', lat: -OBLIQUITY_DEG, lng: -120, name: { en: 'Tropic of Capricorn', ro: 'Tropicul Capricornului' } },
  { id: 'arctic', lat: POLAR_CIRCLE_DEG, lng: 2, name: { en: 'Arctic Circle', ro: 'Cercul polar de nord' } },
  { id: 'antarctic', lat: -POLAR_CIRCLE_DEG, lng: -120, name: { en: 'Antarctic Circle', ro: 'Cercul polar de sud' } },
];
/** The key circles as lng / lat polylines, sampled like the graticule's parallels. */
export function keyCircleLines(sampleDeg = 3): Line[] {
  return KEY_CIRCLES.map((c) => { const line: Line = []; for (let lng = -180; lng <= 180; lng += sampleDeg) line.push([lng, c.lat]); return line; });
}

/** The oceans, in the order they claim room (the Arctic last: it stays only if it fits), each at a point of open water
 *  clear of the key circles. */
export const OCEANS: readonly { id: string; at: readonly [number, number]; name: T }[] = [
  { id: 'atlantic', at: [-38, 44], name: { en: 'Atlantic', ro: 'Atlantic' } },
  { id: 'pacific', at: [-140, 12], name: { en: 'Pacific', ro: 'Pacific' } },
  { id: 'indian', at: [78, -12], name: { en: 'Indian', ro: 'Indian' } },
  { id: 'arctic-ocean', at: [0, 80], name: { en: 'Arctic', ro: 'Arctic' } },
];

/** The graticule ticks: the latitudes on the map's left and right edges, the longitudes along its bottom edge. The
 *  first set of each always, the second (every 30 degrees) only where the whole set fits. */
export const TICK_LATS: readonly (readonly number[])[] = [[60, 0, -60], [30, -30]];
export const TICK_LNGS: readonly (readonly number[])[] = [[-180, -120, -60, 0, 60, 120, 180], [-150, -90, -30, 30, 90, 150]];
/** A tick's figure: "30°N", "120°W" ("V" in Romanian), "0°", "180°". */
export function tickText(kind: 'lat' | 'lng', deg: number, lang: Lang): string {
  const v = Math.abs(deg);
  if (v === 0 || (kind === 'lng' && v === 180)) return `${v}°`;
  return `${v}°${kind === 'lat' ? (deg > 0 ? 'N' : 'S') : deg > 0 ? 'E' : lang === 'ro' ? 'V' : 'W'}`;
}
/** What a graticule tick may read: the only figures the morph writes on the frame. */
export const GRATICULE_TICK = /^(0|30|60|90|120|150|180)°[NSEWV]?$/;

export interface AtlasItem { id: string; kind: 'circle' | 'ocean' | 'tick'; text: string;
  pts: readonly (readonly [number, number])[];
  /** A tick's side of the map. */ side?: 'left' | 'right' | 'bottom';
  /** Items of one group stand or fall together; `needs`: only when that group stands. */ group?: string; needs?: string }
const ITEMS = new Map<Lang, AtlasItem[]>();
/** Every label in the order it claims room: the circles' names, the oceans, then the ticks. */
export function atlasItems(lang: Lang): AtlasItem[] {
  let out = ITEMS.get(lang);
  if (!out) {
    out = [];
    for (const c of KEY_CIRCLES) out.push({ id: `circle.${c.id}`, kind: 'circle', text: c.name[lang], pts: [[c.lng - 4, c.lat], [c.lng, c.lat], [c.lng + 4, c.lat]] });
    for (const o of OCEANS) out.push({ id: `ocean.${o.id}`, kind: 'ocean', text: o.name[lang], pts: [o.at] });
    TICK_LATS.forEach((set, tier) => { for (const lat of set) for (const side of ['left', 'right'] as const) out!.push({ id: `tick.lat.${lat}.${side}`, kind: 'tick', text: tickText('lat', lat, lang), pts: [[side === 'left' ? -180 : 180, lat]], side, group: `lat${tier}`, needs: tier ? 'lat0' : undefined }); });
    TICK_LNGS.forEach((set, tier) => { for (const lng of set) out!.push({ id: `tick.lng.${lng}`, kind: 'tick', text: tickText('lng', lng, lang), pts: [[lng, -90]], side: 'bottom', group: `lng${tier}`, needs: tier ? 'lng0' : undefined }); });
    ITEMS.set(lang, out);
  }
  return out;
}
/** Whether a text on the frame is one of the atlas labels (a label on the map, not a text zone). */
export const isAtlasText = (text: string, lang: Lang): boolean => atlasItems(lang).some((i) => i.text === text);

export interface Box { x: number; y: number; w: number; h: number }
export const overlaps = (a: Box, b: Box, pad = 0): boolean => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
/** The collision rule, simple and the same every time: the labels are taken in their order; one stands if its box
 *  (null: it has no place) is clear, by `pad`, of the obstacles and of every label standing before it. The labels of
 *  a group are tried together and all stand or none does; a group that needs another stands only if that one does. */
export function standing(items: readonly { box: Box | null; group?: string; needs?: string }[], obstacles: readonly Box[], pad: number): boolean[] {
  const out = items.map(() => false), taken: Box[] = [...obstacles], groups = new Map<string, boolean>();
  const clear = (b: Box | null, among: readonly Box[]): b is Box => !!b && !among.some((o) => overlaps(b, o, pad));
  items.forEach((it, i) => {
    if (!it.group) { if (clear(it.box, taken)) { out[i] = true; taken.push(it.box); } return; }
    if (groups.has(it.group)) return;
    const members = items.map((m, j) => [m, j] as const).filter(([m]) => m.group === it.group), set: Box[] = [];
    let ok = !it.needs || groups.get(it.needs) === true;
    for (const [m] of members) { if (!ok) break; if (clear(m.box, taken) && clear(m.box, set)) set.push(m.box); else ok = false; }
    groups.set(it.group, ok);
    if (ok) { for (const [, j] of members) out[j] = true; taken.push(...set); }
  });
  return out;
}
