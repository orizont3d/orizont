// The motion kit on the clip's canvas (core/motion-kit): what a step's `fx.motion` asks for, drawn over the map on
// the clip's clock, the same in Play and in the export. Lines that draw themselves (trim), callouts whose leader
// draws itself to a map point, labels that pop in, a ring that breathes. Every place is [lng, lat], put on the frame
// by the map's own projection each frame, so an element stays on its place; a place the projection cannot give is
// not drawn (null over wrong). The kit's own colors are the clip's text color and its glass, never a data color.
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';
import { leaderPath } from '../leader';
import { noteLayout } from './map-notes';
import type { MotionKitNow } from '../../core/motion-kit/at';
import { easeAt, progressAt } from '../../core/motion-kit/ease';
import { delaysFromField, staggerDelays } from '../../core/motion-kit/stagger';
import { fieldValues } from '../../core/motion-kit/field';
import { closedPath, trimPath, trimWindow, type Pt } from '../../core/motion-kit/trim';
import { calloutAt, popAt } from '../../core/motion-kit/callout';
import { wiggle } from '../../core/motion-kit/noise';
import type { MotionCallouts, MotionLabels, MotionTrim, MotionWiggle } from '../../core/motion-kit/options';

export interface MotionKitDraw { project: (p: [number, number]) => [number, number] | null; colors: CardColors; lang: Lang; manifest: Manifest | null; /** how much of the kit shows (the frame's quiet, 0..1) */ alpha: number }

const UNFILLED = /\{[\w-]+\.[\w-]+\}/;
const stroke = (g: Ctx, pts: Pt[]) => { if (pts.length < 2) return; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); };

/** When each line starts and how far it is at `age`: null = the whole line (reduced motion), 0 = not started. */
export function trimProgress(trim: MotionTrim, i: number, age: number, reduced: boolean): number | null {
  const l = trim.lines[i];
  if (reduced) return null;
  return easeAt(l.ease ?? trim.ease, progressAt(age, l.delay ?? i * trim.each, l.seconds ?? trim.seconds));
}

function drawTrims(g: Ctx, w: number, h: number, trim: MotionTrim, now: MotionKitNow, d: MotionKitDraw) {
  const s = h / 1080;
  trim.lines.forEach((l, i) => {
    const k = trimProgress(trim, i, now.age, now.reduced);
    if (k !== null && k <= 0) return;
    const px: Pt[] = [];
    for (const c of l.closed ? closedPath(l.coords) : l.coords) { const p = d.project(c); if (!p) return; px.push([p[0] * w, p[1] * h]); }
    const win = trimWindow(k, { mode: l.mode ?? trim.mode, head: l.head ?? trim.head, tail: l.tail ?? trim.tail });
    const width = Math.max(1, (l.width ?? trim.width) * s), body = trimPath(px, win.start, win.end), head = trimPath(px, win.headStart, win.end);
    g.lineJoin = 'round'; g.lineCap = 'round';
    // a casing in the frame's background under the line, so it reads over any map
    g.strokeStyle = d.colors.bg ?? d.colors.panel; g.globalAlpha = d.alpha * 0.55; g.lineWidth = width + 2 * s; stroke(g, body);
    g.strokeStyle = l.color || d.colors.text; g.globalAlpha = d.alpha; g.lineWidth = width; stroke(g, body);
    // the head: the same color, a little wider, and a round tip
    if (head.length > 1) { g.lineWidth = width * 1.7; stroke(g, head); const tip = head[head.length - 1]; g.fillStyle = l.color || d.colors.text; g.beginPath(); g.arc(tip[0], tip[1], width * 1.3, 0, Math.PI * 2); g.fill(); }
  });
}

/** When each callout starts (seconds on the kit's clock). */
export const calloutDelays = (c: MotionCallouts) => c.items.map((it, i) => it.delay ?? i * c.each);

function drawCallouts(g: Ctx, w: number, h: number, c: MotionCallouts, now: MotionKitNow, d: MotionKitDraw) {
  const delays = calloutDelays(c);
  c.items.forEach((it, i) => {
    const fr = calloutAt(now.age - delays[i], c, now.reduced);
    const text = fillNumbers(it.text[d.lang], d.manifest, d.lang, null), p = d.project(it.at);
    if (fr.dot <= 0 || !p || UNFILLED.test(text)) return;
    const at: Pt = [p[0] * w, p[1] * h];
    if (at[0] < 0 || at[1] < 0 || at[0] > w || at[1] > h) return;
    const lay = noteLayout(g, w, h, at, text, d.colors, { side: it.side, rise: it.rise }), ink = d.colors.text;
    g.globalAlpha = d.alpha * fr.dot; g.fillStyle = ink; g.beginPath(); g.arc(at[0], at[1], lay.size * 0.16, 0, Math.PI * 2); g.fill();
    // the leader: vertical, then horizontal (ui/leader.ts), drawn from the place as far as its share says
    g.strokeStyle = ink; g.lineWidth = Math.max(1, lay.size * 0.06); g.lineJoin = 'round'; g.lineCap = 'round';
    stroke(g, trimPath(leaderPath(at, [lay.bx, lay.by]), 0, fr.line));
    if (fr.text <= 0) return;
    g.globalAlpha = d.alpha * fr.text; g.font = `600 ${lay.size}px ${d.colors.ui}`; g.textBaseline = 'middle'; g.textAlign = lay.left ? 'right' : 'left';
    lay.lines.forEach((t, k) => { const y = lay.by + (k - (lay.lines.length - 1) / 2) * lay.size * 1.3, x = lay.bx + (lay.left ? -lay.size * 0.4 : lay.size * 0.4); g.lineWidth = lay.size * 0.3; g.strokeStyle = d.colors.panel; g.strokeText(t, x, y); g.fillStyle = ink; g.fillText(t, x, y); });
  });
}

/** When each label starts (seconds after the labels' own delay): by the field when the story names one (the nearest,
 *  the smallest value first), otherwise one after another in the story's order. A label the field cannot place (no
 *  value) starts with the first. */
export function labelDelays(l: MotionLabels): number[] {
  const n = l.items.length;
  if (!l.field) return staggerDelays(n, { each: l.each });
  const f = fieldValues(l.items, l.field).map((v) => v ?? 0);
  return delaysFromField(f, l.field.spread ?? l.each * Math.max(0, n - 1));
}

function drawLabels(g: Ctx, w: number, h: number, l: MotionLabels, now: MotionKitNow, d: MotionKitDraw) {
  const delays = labelDelays(l), size = Math.max(Math.round(h * 0.022), 18 * (h / 1080));
  l.items.forEach((it, i) => {
    // A label that carries a number (a value, a digit or a {layer.stat}) pops in without overshoot.
    const loud = it.value !== undefined || /[0-9{]/.test(it.text[d.lang]);
    const pop = popAt(now.age - l.delay - delays[i], loud ? { ...l, overshoot: 0 } : l, now.reduced);
    const text = fillNumbers(it.text[d.lang], d.manifest, d.lang, null), p = d.project(it.at);
    if (pop.alpha <= 0 || !p || UNFILLED.test(text)) return;
    const x = p[0] * w, y = p[1] * h;
    if (x < 0 || y < 0 || x > w || y > h) return;
    // placed once: the label is always at its anchor; only its size about the anchor and its opacity change
    g.save(); g.translate(x, y); g.scale(pop.scale, pop.scale); g.globalAlpha = d.alpha * pop.alpha;
    g.fillStyle = d.colors.text; g.beginPath(); g.arc(0, 0, size * 0.16, 0, Math.PI * 2); g.fill();
    g.font = `600 ${size}px ${d.colors.ui}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.lineWidth = size * 0.3; g.strokeStyle = d.colors.panel; g.strokeText(text, 0, -size * 0.6); g.fillText(text, 0, -size * 0.6);
    g.restore();
  });
}

/** The ring's radius in px at `age` for a frame `h` px tall: its own radius, breathing by at most `amp` of it. */
export const wiggleRadius = (wg: MotionWiggle, age: number, h: number, reduced: boolean) => wg.radius * (h / 1080) * (1 + wiggle(Math.max(0, age), { freq: wg.freq, amp: Math.min(1, Math.max(0, wg.amp)), seed: wg.seed, loop: wg.loop }, reduced));

function drawWiggle(g: Ctx, w: number, h: number, wg: MotionWiggle, now: MotionKitNow, d: MotionKitDraw) {
  const p = wg.at ? d.project(wg.at) : null;
  if (!p) return;
  const s = h / 1080, a = d.alpha * easeAt('out', progressAt(now.reduced ? 1 : now.age, 0, 0.4));
  if (a <= 0) return;
  g.globalAlpha = a; g.strokeStyle = d.colors.text; g.lineWidth = Math.max(1, 1.5 * s); g.setLineDash([4 * s, 4 * s]);
  g.beginPath(); g.arc(p[0] * w, p[1] * h, wiggleRadius(wg, now.age, h, now.reduced), 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
}

/** Everything the step's motion kit draws on this frame, under the clip's cards. */
export function drawMotionKit(g: Ctx, w: number, h: number, now: MotionKitNow, d: MotionKitDraw) {
  if (d.alpha <= 0) return;
  const { trim, callouts, labels, wiggle: wg } = now.kit;
  g.save();
  if (trim.enabled) drawTrims(g, w, h, trim, now, d);
  if (wg.enabled) drawWiggle(g, w, h, wg, now, d);
  if (labels.enabled) drawLabels(g, w, h, labels, now, d);
  if (callouts.enabled) drawCallouts(g, w, h, callouts, now, d);
  g.restore();
}
