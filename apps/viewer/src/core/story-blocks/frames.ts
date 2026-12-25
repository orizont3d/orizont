// The blocks on the frame-by-frame video path. A frame is a function of (block, frame number, fps) only: no clock, no
// randomness, no state carried from the frame before, so frame k renders the same whether the export starts at 0 or
// at k, and two exports give the same numbers (frames.test.ts). Times are counted in whole frames, then divided, so a
// long clip does not drift. A web-only block (sidecar) has no frames and says why (VIDEO_SUPPORT).
import { easeAt } from '../motion-kit/ease';
import type { Story } from '../stories';
import { VIDEO_SUPPORT, type Cam, type StoryBlock, type SwipeBlock, type TimelineBlock, type TourBlock } from './model';

export type BlockFrame =
  | { type: 'swipe'; divider: number }
  | { type: 'timeline'; value: number; label: string }
  | { type: 'tour'; stop: number; camera: Cam; flying: boolean };

const r = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;

/** The seconds a block takes in the clip: a swipe or a timeline lasts its step; a tour, its holds and flights. Null for
 *  a web-only block. */
export function blockSeconds(b: StoryBlock, s: Story): number | null {
  if (VIDEO_SUPPORT[b.type].kind === 'web-only') return null;
  if (b.type === 'tour') { const v = b.video ?? { hold: 2, fly: 2 }; return b.stops.length ? b.stops.length * v.hold + (b.stops.length - 1) * v.fly : 0; }
  if (b.type === 'swipe' || b.type === 'timeline') return s.steps[b.step]?.duration ?? null;
  return null;
}

export function frameCount(b: StoryBlock, s: Story, fps: number): number | null {
  const sec = blockSeconds(b, s);
  return sec === null ? null : Math.max(1, Math.round(sec * fps));
}

/** A value of the timeline as its label: years as written, months as YYYY-MM, days as YYYY-MM-DD (value = days since
 *  1970-01-01, UTC). */
export function timeLabel(unit: TimelineBlock['unit'], v: number): string {
  if (unit === 'year') return String(Math.round(v));
  if (unit === 'month') { const m = Math.round(v); const y = Math.floor(m / 12); return `${y}-${String(m - y * 12 + 1).padStart(2, '0')}`; }
  return new Date(Math.round(v) * 86400000).toISOString().slice(0, 10);
}

/** A timeline value snapped to the slider step, inside the range. */
export function snapTime(b: TimelineBlock, v: number): number {
  const [a, z] = b.range;
  const k = Math.round((Math.min(z, Math.max(a, v)) - a) / b.every);
  return r(Math.min(z, a + k * b.every), 6);
}

function swipeAt(b: SwipeBlock, x: number): BlockFrame {
  const v = b.video ?? { from: b.start, to: b.start };
  return { type: 'swipe', divider: r(lerp(v.from, v.to, easeAt(v.ease ?? 'inOut', x)), 2) };
}
function timelineAt(b: TimelineBlock, x: number): BlockFrame {
  const v = b.video ?? { from: b.range[0], to: b.range[1] };
  const value = snapTime(b, lerp(v.from, v.to, x));
  return { type: 'timeline', value, label: timeLabel(b.unit, value) };
}
/** Bearing the short way round. */
const turn = (a: number, b: number, x: number) => { const d = ((b - a + 540) % 360) - 180; return (((a + d * x) % 360) + 360) % 360; };
function tourAt(b: TourBlock, sec: number): BlockFrame | null {
  if (!b.stops.length) return null;
  const v = b.video ?? { hold: 2, fly: 2 }, seg = v.hold + v.fly;
  const k = Math.min(b.stops.length - 1, Math.floor(sec / seg));
  const inSeg = sec - k * seg;
  const a = b.stops[k].cam;
  if (inSeg <= v.hold || k === b.stops.length - 1 || v.fly <= 0) return { type: 'tour', stop: k, camera: [...a] as Cam, flying: false };
  const z = b.stops[k + 1].cam, x = easeAt('camera', (inSeg - v.hold) / v.fly);
  const cam: Cam = [r(lerp(a[0], z[0], x), 6), r(lerp(a[1], z[1], x), 6), r(lerp(a[2], z[2], x), 4), r(turn(a[3], z[3], x), 3), r(lerp(a[4], z[4], x), 3)];
  return { type: 'tour', stop: x < 0.5 ? k : k + 1, camera: cam, flying: true };
}

/** The block at frame `frame` (0-based) of its own span, at `fps`. Null for a web-only block or one with no span. */
export function blockFrameAt(b: StoryBlock, s: Story, frame: number, fps: number): BlockFrame | null {
  const n = frameCount(b, s, fps);
  if (n === null) return null;
  const f = Math.min(n - 1, Math.max(0, Math.floor(frame)));
  const x = n <= 1 ? 1 : f / (n - 1);
  switch (b.type) {
    case 'swipe': return swipeAt(b, x);
    case 'timeline': return timelineAt(b, x);
    case 'tour': return tourAt(b, f / fps);
    default: return null;
  }
}

/** Every frame of a block (the exporter's list), or null for a web-only block. */
export function blockFrames(b: StoryBlock, s: Story, fps: number): BlockFrame[] | null {
  const n = frameCount(b, s, fps);
  if (n === null) return null;
  return Array.from({ length: n }, (_, k) => blockFrameAt(b, s, k, fps)!);
}
