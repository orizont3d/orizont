// Story blocks (adoption queue #17): four page blocks in the manner of ArcGIS StoryMaps, written into the story file
// (`blocks`, schemas/story.schema.json) and read by the page runtime (the *Block.tsx components) and the video path
// (frames.ts). Pure: no React, no MapLibre. Nothing is mutated, so the story writer keeps the file's bytes where
// nothing changed and undo gives back the exact file.
//
//   swipe     two layer sets (two years) under one view, a draggable divider; keyboard: arrows, Page keys, Home / End
//   sidecar   the story's steps as text panels scrolling beside a pinned map; the panel in view chooses the step
//   timeline  a time slider bound to a temporal field of a layer; play / pause
//   tour      a list of places (each a camera), next / previous, the list itself as the alternative to the map
import type { Lang } from '../types';
import type { Story } from '../stories';

export type Cam = [number, number, number, number, number];
export type Text2 = Record<Lang, string>;
export const BLOCK_TYPES = ['swipe', 'sidecar', 'timeline', 'tour'] as const;
export type BlockType = typeof BLOCK_TYPES[number];

/** One side of a swipe: the layers (modules) shown there and the story clock (`t`) on that side, if it has its own. */
export interface SwipeSide { label: Text2; modules: string[]; t?: string }
export interface SwipeBlock {
  type: 'swipe'; id: string;
  /** The step whose view the swipe sits on (0-based). */
  step: number;
  left: SwipeSide; right: SwipeSide;
  /** Where the divider starts, in percent of the width from the left. */
  start: number;
  /** In the clip: the divider moves from `from` to `to` percent over the step, with an ease of motion-kit. */
  video?: { from: number; to: number; ease?: 'linear' | 'inOut' | 'settle' };
}
export interface SidecarBlock {
  type: 'sidecar'; id: string;
  /** The steps shown as panels, in order (0-based); absent = every step of the story. */
  steps?: number[];
  side: 'left' | 'right';
}
export interface TimelineBlock {
  type: 'timeline'; id: string;
  step: number;
  /** The layer and its temporal field the slider filters (field values compared as numbers in `unit`). */
  layer: string; field: string;
  unit: 'year' | 'month' | 'day';
  range: [number, number];
  /** The slider's step and the play speed (values per second). */
  every: number; perSecond: number;
  /** Show everything up to the value (`cumulative`) or only the value (`instant`). */
  mode: 'cumulative' | 'instant';
  video?: { from: number; to: number };
}
export interface TourStop { title: Text2; text?: Text2; cam: Cam }
export interface TourBlock {
  type: 'tour'; id: string;
  stops: TourStop[];
  /** In the clip: seconds per stop (the hold) and seconds of flight between stops. */
  video?: { hold: number; fly: number };
}
export type StoryBlock = SwipeBlock | SidecarBlock | TimelineBlock | TourBlock;
export type WithBlocks = Story & { blocks?: StoryBlock[] };

export const LIMITS = { maxBlocks: 12, maxStops: 30, minPct: 0, maxPct: 100 } as const;

/** Whether a block has a frame-by-frame form in the clip ('frames') or exists on the web page only ('web-only'), and why. */
export const VIDEO_SUPPORT: Record<BlockType, { kind: 'frames' | 'web-only'; why: Text2 }> = {
  swipe: { kind: 'frames', why: { en: 'The divider moves on the clip clock from its start to its end value.', ro: 'Separatorul se mișcă pe ceasul clipului de la valoarea de început la cea de final.' } },
  sidecar: { kind: 'web-only', why: { en: 'Scrolling is a reading gesture: the clip already plays the same steps one after another.', ro: 'Derularea e un gest de citire: clipul joacă deja aceiași pași, unul după altul.' } },
  timeline: { kind: 'frames', why: { en: 'The value advances on the clip clock, snapped to the slider step.', ro: 'Valoarea avansează pe ceasul clipului, rotunjită la pasul glisorului.' } },
  tour: { kind: 'frames', why: { en: 'Each stop holds, then the camera flies to the next one on the clip clock.', ro: 'Fiecare oprire stă pe loc, apoi camera zboară la următoarea, pe ceasul clipului.' } },
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const clampPct = (x: number) => clamp(Math.round(x * 10) / 10, LIMITS.minPct, LIMITS.maxPct);

/** A new block of a type, with values a person sees and changes (the tour starts at the step's camera). */
export function newBlock(type: BlockType, id: string, s: Story, step = 0): StoryBlock {
  const at = clamp(step, 0, Math.max(0, s.steps.length - 1));
  const mods = s.steps[at]?.modules ?? s.modules ?? [];
  switch (type) {
    case 'swipe': return { type, id, step: at, start: 50, left: { label: { en: 'Before', ro: 'Înainte' }, modules: [...mods] }, right: { label: { en: 'After', ro: 'După' }, modules: [...mods] }, video: { from: 20, to: 80, ease: 'inOut' } };
    case 'sidecar': return { type, id, side: 'left' };
    case 'timeline': return { type, id, step: at, layer: mods[0] ?? '', field: '', unit: 'year', range: [2000, 2025], every: 1, perSecond: 2, mode: 'cumulative', video: { from: 2000, to: 2025 } };
    case 'tour': return { type, id, stops: s.steps[at] ? [{ title: { en: 'Stop 1', ro: 'Oprirea 1' }, cam: [...s.steps[at].cam] as Cam }] : [], video: { hold: 2, fly: 2 } };
  }
}

/** The first free id of the form `<type>-<n>`. */
export function freeId(blocks: readonly StoryBlock[], type: BlockType): string {
  for (let n = 1; ; n++) if (!blocks.some((b) => b.id === `${type}-${n}`)) return `${type}-${n}`;
}

/** What is wrong with a block, in words (empty = fine). Null over wrong: the runtime shows these instead of guessing. */
export function checkBlock(b: StoryBlock, s: Story): string[] {
  const out: string[] = [];
  const n = s.steps.length;
  const stepOk = (i: number) => Number.isInteger(i) && i >= 0 && i < n;
  switch (b.type) {
    case 'swipe':
      if (!stepOk(b.step)) out.push(`step ${b.step + 1} is not in the story`);
      if (!b.left.modules.length && !b.right.modules.length) out.push('both sides show no layer');
      if (b.start < 0 || b.start > 100) out.push('the divider start is outside 0 to 100');
      break;
    case 'sidecar':
      for (const i of b.steps ?? []) if (!stepOk(i)) out.push(`step ${i + 1} is not in the story`);
      break;
    case 'timeline':
      if (!stepOk(b.step)) out.push(`step ${b.step + 1} is not in the story`);
      if (!b.layer) out.push('no layer chosen');
      if (!b.field) out.push('no temporal field chosen');
      if (!(b.range[0] < b.range[1])) out.push('the range start must be before its end');
      if (!(b.every > 0)) out.push('the slider step must be above zero');
      if (!(b.perSecond > 0)) out.push('the play speed must be above zero');
      break;
    case 'tour':
      if (!b.stops.length) out.push('the tour has no stop');
      b.stops.forEach((st, k) => { if (!st.cam.every(Number.isFinite)) out.push(`stop ${k + 1} has no camera`); });
      break;
  }
  return out;
}

// ---- pure edits on the story ----------------------------------------------------------------------------------------

export const blocksOf = (s: Story): StoryBlock[] => (s as WithBlocks).blocks ?? [];
const withBlocks = (s: Story, blocks: StoryBlock[]): Story => {
  const out = { ...s } as WithBlocks;
  if (blocks.length) out.blocks = blocks; else delete out.blocks;
  return out;
};

export function addBlock(s: Story, b: StoryBlock, at = blocksOf(s).length): Story {
  const list = blocksOf(s);
  if (list.length >= LIMITS.maxBlocks || list.some((x) => x.id === b.id)) return s;
  const k = clamp(at, 0, list.length);
  return withBlocks(s, [...list.slice(0, k), b, ...list.slice(k)]);
}
export function removeBlock(s: Story, id: string): Story {
  const list = blocksOf(s);
  return list.some((b) => b.id === id) ? withBlocks(s, list.filter((b) => b.id !== id)) : s;
}
export function moveBlock(s: Story, id: string, to: number): Story {
  const list = blocksOf(s), from = list.findIndex((b) => b.id === id);
  if (from < 0 || to < 0 || to >= list.length || from === to) return s;
  const next = [...list]; const [m] = next.splice(from, 1); next.splice(to, 0, m);
  return withBlocks(s, next);
}
/** The block with `patch` merged in (type and id never change); the same story when nothing differs. */
export function updateBlock(s: Story, id: string, patch: Record<string, unknown>): Story {
  const list = blocksOf(s), k = list.findIndex((b) => b.id === id);
  if (k < 0) return s;
  const cur = list[k] as unknown as Record<string, unknown>;
  const changed = Object.entries(patch).some(([key, v]) => key !== 'type' && key !== 'id' && JSON.stringify(cur[key]) !== JSON.stringify(v));
  if (!changed) return s;
  const next = { ...cur };
  for (const [key, v] of Object.entries(patch)) { if (key === 'type' || key === 'id') continue; if (v === undefined) delete next[key]; else next[key] = v; }
  return withBlocks(s, list.map((b, j) => (j === k ? (next as unknown as StoryBlock) : b)));
}

/** The blocks with their step indices moved by `to(old) -> new | null` (the editor calls it after moving or removing a
 *  step). A swipe or timeline on a removed step falls back to step 0 and says so through checkBlock only if 0 is gone. */
export function remapBlocks(s: Story, to: (old: number) => number | null): Story {
  const list = blocksOf(s);
  if (!list.length) return s;
  let changed = false;
  const next = list.map((b) => {
    if (b.type === 'swipe' || b.type === 'timeline') { const j = to(b.step) ?? 0; if (j === b.step) return b; changed = true; return { ...b, step: j }; }
    if (b.type === 'sidecar' && b.steps) {
      const steps = b.steps.flatMap((i) => { const j = to(i); return j === null ? [] : [j]; });
      if (steps.length === b.steps.length && steps.every((v, k) => v === b.steps![k])) return b;
      changed = true; return { ...b, steps };
    }
    return b;
  });
  return changed ? withBlocks(s, next) : s;
}
