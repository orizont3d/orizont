import type { Story, StoryStep } from '../stories';

export type Lang = 'en' | 'ro';
export type Text = Record<Lang, string>;
export const L = (en: string, ro: string): Text => ({ en, ro });

/** What a template reads of places/<id>/place.json. */
export interface TemplatePlace {
  id: string;
  name: Text;
  center: [number, number];
  camera: { zoom: number; pitch?: number; bearing?: number };
  timezone?: string;
  modules?: string[];
}

/** An effect a template turns on over the minimal base, with the reason. */
export interface OptIn { fx: string; why: string }

export type TemplateResult = { story: Story; optIns: OptIn[] } | { skip: string };

/** The camera at the place: its own overview zoom, closer by `dz`. */
export const camAt = (p: TemplatePlace, dz: number, bearing = 0, pitch = 45): StoryStep['cam'] =>
  [+p.center[0].toFixed(5), +p.center[1].toFixed(5), +(p.camera.zoom + dz).toFixed(2), bearing, pitch];

export function baseStoryFrom(file: unknown): Story {
  const s = structuredClone((file as { story: Story }).story) as Story & { clip?: { music?: unknown } };
  if (s.clip) delete s.clip.music;
  return s;
}

/** Why a place cannot take a template at all (no centre, no camera, no name): null when it can. */
export function placeProblem(p: Partial<TemplatePlace> | null | undefined): string | null {
  if (!p || typeof p !== 'object') return 'no place.json';
  if (!p.id) return 'the place has no id';
  if (!Array.isArray(p.center) || p.center.length !== 2 || !p.center.every(Number.isFinite)) return `places/${p.id}/place.json has no center`;
  if (!p.camera || !Number.isFinite(p.camera.zoom)) return `places/${p.id}/place.json has no camera zoom`;
  if (!p.name?.en || !p.name?.ro) return `places/${p.id}/place.json has no name in English and Romanian`;
  return null;
}

/** Every text of a story, for the language checks: each must have both languages and no long dash. */
export function storyTexts(s: Story): Text[] {
  const out: Text[] = [s.title as Text, s.objective as Text];
  for (const st of s.steps) {
    for (const k of ['text', 'title', 'chapter', 'sub', 'big'] as const) if (st[k as keyof StoryStep]) out.push(st[k as keyof StoryStep] as unknown as Text);
    for (const sh of (st.short ?? []) as { text: Text }[]) out.push(sh.text);
  }
  return out;
}

export function num(v: number, lang: Lang, digits = 0): string {
  const fixed = v.toFixed(digits);
  const [int, dec] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ro' ? ' ' : ',');
  return dec ? `${grouped}${lang === 'ro' ? ',' : '.'}${dec}` : grouped;
}

/** Great-circle distance in km. */
export function km(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
