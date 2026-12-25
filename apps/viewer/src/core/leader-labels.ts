// Here: the step's labels with their texts filled from the manifest, where every box stands (the offset, the clamp
// inside the frame's safe area, an order and a search that keep boxes off each other and off the points) and the
// leader's dots. The clip's 2D canvas draws them (ui/clip-overlay/draw-frame-source.ts drawLeaderLabels); the
// points' places in the frame come from the map's own projection (ClipFrame.project).
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from './types';

export interface LeaderLabel {
  /** The point on the map (lng / lat). */
  at: [number, number];
  /** The label; may hold manifest placeholders ("{canal.z_in_m} m"). */
  text: Record<Lang, string>;
  /** The box's offset from the point, % of the frame's height: dx < 0 the box to the left of the point, dy < 0 above. */
  dx: number; dy: number;
}

export interface LeaderLabelsLook { enabled: boolean; labels: LeaderLabel[] }
export const LEADER_LABELS: LeaderLabelsLook = { enabled: false, labels: [] };

export interface FilledLabel { at: [number, number]; text: string; dx: number; dy: number }

/** The step's labels (fx.leaderLabels) in the clip's language, the placeholders filled from the manifest. A label whose
 *  figure the manifest does not have is left out ("null over wrong": never a dash or a typed number in a box on the
 *  map), and so is one without a place or a text. */
export function leaderLabelsOf(fx: unknown, lang: Lang, manifest: Manifest | null): FilledLabel[] {
  const look = (fx as { leaderLabels?: Partial<LeaderLabelsLook> } | undefined)?.leaderLabels;
  if (!look?.enabled || !Array.isArray(look.labels)) return [];
  const out: FilledLabel[] = [];
  for (const l of look.labels) {
    const raw = l?.text?.[lang], at = l?.at;
    if (typeof raw !== 'string' || !Array.isArray(at) || at.length < 2 || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) continue;
    const text = fillNumbers(raw, manifest, lang, null).trim();
    if (!text || /\{[\w-]+\.[\w-]+\}/.test(text)) continue;
    out.push({ at: [at[0], at[1]], text, dx: Number.isFinite(l.dx) ? l.dx : 0, dy: Number.isFinite(l.dy) ? l.dy : 0 });
  }
  return out;
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface LeaderInput {
  /** The point in the frame's pixels; null when the map does not show it. */
  anchor: [number, number] | null;
  /** The box's size and its offset from the point, pixels. */
  w: number; h: number; dx: number; dy: number;
}

export interface PlacedLabel {
  /** The label's index in the input. */
  i: number; box: Rect; anchor: [number, number];
  /** Where the leader leaves the box: the box's nearest point to the anchor. */
  from: [number, number];
}

const overlaps = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where every label's box stands. The box starts at its offset from the point and is clamped inside `safe`. Labels are
 *  placed in the order of their points down the frame (then left to right), each kept `gap` px off the boxes placed
 *  before and off every label's point: one that would overlap moves up or down to the nearest free place, then tries
 *  the point's other side, and is left out when there is no room (a hidden label, never two boxes on each other). A
 *  label whose point is outside the safe area's frame (`frame`) or unknown is left out. */
export function placeLeaders(items: LeaderInput[], frame: Rect, safe: Rect, gap: number): PlacedLabel[] {
  const live = items.map((it, i) => ({ it, i })).filter(({ it }) => it.anchor && it.anchor[0] >= frame.x && it.anchor[0] <= frame.x + frame.w && it.anchor[1] >= frame.y && it.anchor[1] <= frame.y + frame.h && it.w <= safe.w && it.h <= safe.h);
  live.sort((a, b) => a.it.anchor![1] - b.it.anchor![1] || a.it.anchor![0] - b.it.anchor![0] || a.i - b.i);
  // every point is kept clear: a box on a point would hide what its neighbour's leader points at
  const dots: Rect[] = live.map(({ it }) => ({ x: it.anchor![0], y: it.anchor![1], w: 0, h: 0 }));
  const placed: PlacedLabel[] = [];
  const free = (r: Rect) => r.x >= safe.x - 1e-9 && r.y >= safe.y - 1e-9 && r.x + r.w <= safe.x + safe.w + 1e-9 && r.y + r.h <= safe.y + safe.h + 1e-9
    && !placed.some((p) => overlaps(r, p.box, gap)) && !dots.some((d) => overlaps(r, d, gap));
  for (const { it, i } of live) {
    const [ax, ay] = it.anchor!;
    let got: Rect | null = null;
    for (const dx of it.dx === 0 ? [0] : [it.dx, -it.dx]) {
      const x = clamp(dx < 0 ? ax + dx - it.w : dx > 0 ? ax + dx : ax - it.w / 2, safe.x, safe.x + safe.w - it.w);
      const y0 = clamp(ay + it.dy - it.h / 2, safe.y, safe.y + safe.h - it.h);
      // the wished place, then just under and just over everything in the way, the nearest first
      const ys = [y0];
      for (const o of [...placed.map((p) => p.box), ...dots]) if (x < o.x + o.w + gap && o.x < x + it.w + gap) ys.push(o.y + o.h + gap, o.y - gap - it.h);
      ys.sort((a, b) => Math.abs(a - y0) - Math.abs(b - y0));
      const y = ys.find((v) => free({ x, y: v, w: it.w, h: it.h }));
      if (y !== undefined) { got = { x, y, w: it.w, h: it.h }; break; }
    }
    if (!got) continue;
    placed.push({ i, box: got, anchor: [ax, ay], from: [clamp(ax, got.x, got.x + got.w), clamp(ay, got.y, got.y + got.h)] });
  }
  return placed;
}

/** The leader as dots: a line of `length` px drawn with round caps and this dash pattern ([0, gap]) shows a dot every
 *  `gap` px, the gap fitted so that the first dot is on the box and the last on the point (no half dot at an end).
 *  Null for a leader too short to hold two dots. */
export function leaderDots(length: number, spacing: number): { dash: [number, number]; count: number } | null {
  if (!(length > 0) || !(spacing > 0) || length < spacing) return null;
  const n = Math.max(1, Math.round(length / spacing));
  return { dash: [0, length / n], count: n + 1 };
}
