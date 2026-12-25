import type { Story } from './stories';
import { stepAt } from './video-timeline';

/** Where the scan's head is along the line (0 the eye, 1 the target) `u` seconds into its step: one pass every
 *  `period` seconds, easing in and out, so it slows at the target and at the eye. */
export function scanHead(u: number, period: number): number {
  if (!(period > 0)) return 1;
  const k = (Math.max(0, u) % period) / period;
  return k * k * (3 - 2 * k);
}

/** MapLibre's `line-gradient` for the scan: the line faint everywhere, bright over `head` of its length behind the
 *  head's place `p` (a comet: bright at the head, fading behind it), as stops on `line-progress`. */
export function scanGradient(p: number, head: number, bright: string, faint: string): unknown[] {
  const h = Math.max(0.02, Math.min(0.5, head)), at = Math.max(0, Math.min(1, p)), eps = 1e-4;
  const tail = at - h;
  const stops: [number, string][] = [];
  if (tail > 0) stops.push([0, faint], [tail, faint]); else if (at > 0) stops.push([0, faint]);
  stops.push([at, bright]);
  if (at + eps < 1) stops.push([at + eps, faint], [1, faint]); else if (at < 1) stops.push([1, faint]);
  // Stops strictly increasing, as the expression requires.
  const out: [number, string][] = [];
  for (const st of stops) if (!out.length || st[0] > out[out.length - 1][0]) out.push(st);
  return ['interpolate', ['linear'], ['line-progress'], ...out.flat()];
}

/** The seconds into a step that shows the line of sight (`fx.sightLine.enabled`), at t of the clip; null elsewhere. */
export function sightScanAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { sightLine?: { enabled?: boolean; eyeOnly?: boolean; probe?: string } } | undefined)?.sightLine;
  // A step that draws the eye alone (`eyeOnly`) casts no line, so no scan runs on it.
  return d?.enabled && !d.eyeOnly ? Math.max(0, t - start) : null;
}

let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The clip's clock for the scan (seconds into its step; null: no clip is driving it, the browser's clock runs it). */
export function setSightScan(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const sightScanNow = () => current;
export function onSightScan(fn: ((u: number) => void) | null) { listener = fn; }
