import { type Format } from '../../core/series-cards';
import { type Story } from '../../core/stories';


import type { Manifest } from '@orizont3d/data/manifest';
import { type Epoch } from '../../core/satellite-epochs';
/** A computed section grows from the eye to the target over this share of its step, after `delay` s. */
/** The section grows from the step's
 *  landing (not from its start, when the camera is still flying and the chart not yet in its lane), over `share` of
 *  the time left in the step; its bare card at full size and with a denser glass (SIGHT_CARD). */
export const SIGHT_GROW = { delay: 0.3, share: 0.45 };
/** 16:9's card is the story panel's 460 px (a quarter of the frame): the section takes it at 1.4, held at the frame's
 *  corner (ui/clip-card.ts); the top and the square formats already give the card the safe width. */
export const sightCard = (format: Format) => ({ scale: format === '16x9' ? 1.4 : 1, glass: 0.72 });

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Cam = [number, number, number, number, number];
export type Step = Story['steps'][number];
/** The place's Landsat epochs in the manifest, none elsewhere. */
export const epochsOf = (m: Manifest | null): Epoch[] => (m as unknown as Record<string, { epochs?: Epoch[] }> | null)?.landsat?.epochs ?? [];

/** The step on screen at `time` seconds into the clip, and when it started. */
/** The export's 16:9 frame width (px): the Play preview's ending scene is drawn up to it. */
export const EXPORT_FRAME_W = 1920;

export function stepAtTime(clip: Story, time: number): { i: number; start: number } {
  let acc = 0, i = 0, start = 0;
  for (let k = 0; k < clip.steps.length; k++) { if (time >= acc) { i = k; start = acc; } acc += clip.steps[k].duration; }
  return { i, start };
}
