// "Your data" as a step of a place's story. Pure: no React, no map, no network.
//
// The interface for the story templates (the "Primul tur" template of the instant point adds it as its step later):
//   userLayersFor(place)            -> the visitor's visible layers that fall in the place's box (YourDataLayer[]),
//                                     in the order they were opened; [] when there is none (the template skips the step).
//   yourDataStep(place, layers)     -> one StoryStep "Your data" / "Datele tale" framing those layers, or null for [].
//                                     The step names each file and its feature count, says the data is the visitor's
//                                     and not checked, and carries no `modules` / `theme`: it keeps the story's own.
//   withYourData(base, place, ...)  -> a copy of a story with that step at its end, id `mine-yourdata-<place>` (so
//                                     core/stories.ts putStory takes it and no published story is replaced), or null.
// A template calls `yourDataStep(place, userLayersFor(place))` and pushes the result when it is not null. The layers are
// drawn by the "Your data" host (YourFile.tsx), whatever the step's modules; the step only moves the camera and speaks.
import type { Story, StoryStep } from '../core/stories';
import type { Lang } from '../core/types';
import { getLayers, type UserLayer } from './registry';

type Bbox = [number, number, number, number];
export interface PlaceBox { id: string; bbox: Bbox; name?: Record<Lang, string> }

export interface YourDataLayer { id: string; name: string; format: string; features: number; bbox: Bbox; kept: boolean }

const meets = (a: Bbox, b: Bbox) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** The visitor's visible layers that touch the place's box. */
export function userLayersFor(place: PlaceBox, layers: readonly UserLayer[] = getLayers()): YourDataLayer[] {
  return layers.filter((l) => l.visible && l.parsed.bbox && meets(l.parsed.bbox as Bbox, place.bbox))
    .map((l) => ({ id: l.id, name: l.parsed.name, format: l.parsed.format, features: l.parsed.stats.kept, bbox: l.parsed.bbox as Bbox, kept: !!l.kept }));
}

/** A camera [lng, lat, zoom, bearing, pitch] that frames a box (flat, north up). */
export function frame(b: Bbox): [number, number, number, number, number] {
  const span = Math.max(b[2] - b[0], (b[3] - b[1]) * 1.6);
  const zoom = span <= 0 ? 15 : Math.min(16, Math.max(3, Math.log2(360 / span) - 0.6));
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.round(zoom * 10) / 10, 0, 0];
}

const fmt = (v: number, lang: Lang) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');

export const YOUR_DATA_STEP_TEXT = {
  title: { en: 'Your data', ro: 'Datele tale' },
  one: { en: (name: string, k: number) => `${name}, ${fmt(k, 'en')} ${k === 1 ? 'feature' : 'features'}`, ro: (name: string, k: number) => `${name}, ${fmt(k, 'ro')} ${k === 1 ? 'obiect' : k === 0 || (k % 100 >= 1 && k % 100 <= 19) ? 'obiecte' : 'de obiecte'}` },
  lead: { en: 'Your data on this map', ro: 'Datele tale pe această hartă' },
  note: { en: 'They are yours, not checked by us, and they stay in this browser.', ro: 'Sunt ale tale, neverificate de noi, și rămân în acest browser.' },
} as const;

/** The "Your data" step for the layers in a place; null when there is none. */
export function yourDataStep(_place: PlaceBox, layers: readonly YourDataLayer[]): StoryStep | null {
  if (!layers.length) return null;
  const box = layers.reduce<Bbox>((a, l) => [Math.min(a[0], l.bbox[0]), Math.min(a[1], l.bbox[1]), Math.max(a[2], l.bbox[2]), Math.max(a[3], l.bbox[3])], [...layers[0].bbox] as Bbox);
  const cam = frame(box);
  const T = YOUR_DATA_STEP_TEXT;
  const text = (lang: Lang) => `${T.lead[lang]}: ${layers.map((l) => T.one[lang](l.name, l.features)).join('; ')}. ${T.note[lang]}`;
  return { cam, duration: 7, focus: [cam[0], cam[1]], title: { en: T.title.en, ro: T.title.ro }, text: { en: text('en'), ro: text('ro') } };
}

/** A story with the "Your data" step at its end (`base` = the place's story, or null for a story of that one step). */
export function withYourData(base: Story | null | undefined, place: PlaceBox, layers: readonly YourDataLayer[], fallback: { theme: string; modules: string[] }): Story | null {
  const step = yourDataStep(place, layers);
  if (!step) return null;
  const name = place.name ?? { en: place.id, ro: place.id };
  if (base) return { ...base, id: `mine-yourdata-${place.id}`, steps: [...base.steps, step] };
  return {
    id: `mine-yourdata-${place.id}`, day: 0, challenge: 'Your data', place: place.id,
    title: { en: `Your data in ${name.en}`, ro: `Datele tale în ${name.ro}` },
    objective: { en: 'Your own files on the map', ro: 'Fișierele tale pe hartă' },
    theme: fallback.theme, modules: fallback.modules, steps: [step],
  };
}
