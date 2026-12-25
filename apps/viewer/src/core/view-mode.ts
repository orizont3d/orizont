// A story step's view: '3d' (as always), '2.5d' (tilted, the buildings up, the terrain flat) or '2d' (from
// above, north as set, the terrain flat, the buildings as footprints). Pure here: the step's pitch, and the growth of
// the buildings and the terrain (0 flat .. 1 full) at a time of the clip, so the export is a function of the frame
// (ui/VideoExport.tsx) and the live map runs the same curve on its own clock (map/view-mode.ts).
import type { Story, StoryStep } from './stories';

export type SceneView = '2d' | '2.5d' | '3d';
/** What the map is told: the view, and over how many seconds the heights grow from flat (0 = at once). */
export interface Scene { view: SceneView; grow: number }

export const viewOf = (st: Pick<StoryStep, 'view'> | undefined): SceneView => st?.view ?? '3d';
/** The step's pitch under its view: 2d from above, 2.5d between 30 and 45 degrees, 3d as set. */
export function viewPitch(view: SceneView, pitch: number): number {
  return view === '2d' ? 0 : view === '2.5d' ? Math.min(45, Math.max(30, pitch)) : pitch;
}
/** The seconds of a step's flight in (the same as cameraAt's). */
export const flyOf = (st: Pick<StoryStep, 'duration' | 'fly'>) => Math.max(0.001, Math.min(st.duration, st.fly ?? Math.min(3, st.duration * 0.6)));
/** The scene a step asks for live: its view, and the growth's seconds when it rises out of a flat step. */
export function sceneOf(s: Story, i: number, flySeconds?: number): Scene | undefined {
  const st = s.steps[i];
  if (!st?.view && !s.steps[i - 1]?.view) return undefined;
  const view = viewOf(st);
  return { view, grow: view !== '2d' && viewOf(s.steps[i - 1]) === '2d' ? (flySeconds ?? flyOf(st)) : 0 };
}
/** The heights' scale at `u` seconds into step i: 0 on a flat step; rising with the flight in, out of a flat step; 1 else. */
export function growAt(s: Story, i: number, u: number): number {
  const st = s.steps[i];
  if (viewOf(st) === '2d') return 0;
  if (viewOf(s.steps[i - 1]) !== '2d') return 1;
  const k = Math.min(1, Math.max(0, u / flyOf(st)));
  return 1 - (1 - k) * (1 - k);
}

/** The export's growth, set frame by frame (null: the live map runs its own). */
let current: number | null = null;
let listener: ((k: number) => void) | null = null;
export function setGrow(k: number | null) { if (k === current) return; current = k; if (k !== null) listener?.(k); }
export const growNow = () => current;
export function onGrow(fn: ((k: number) => void) | null) { listener = fn; }
