// The motion kit's text animator on the clip's canvas (core/motion-kit/text-animator.ts): the lines of the clip's
// text box drawn unit by unit while they enter, each unit at its own opacity and a little below its place. Marked
// words (`[[...]]`, core/text-marks.ts) keep their bold face and their stress color. Once every unit is in place
// nothing is drawn here: the box draws its text as it always does, so the rested frame is the same as without the
// animator. The frame's state is set by the clip's overlay for the text it is about to draw, as the other
// per-frame values of the overlay are (ui/clip-short.ts setLineScale).
import { hasMarks, markColorFor, splitMarks, warmInkFor, type WarmInk } from '@orizont3d/data/text-marks';
import { textAt, type TextAnimLook } from '../core/motion-kit/text-animator';
import { boldOf } from './marked-text';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface TextMotion { /** seconds since the text started to enter */ age: number; look: Partial<TextAnimLook>; reduced: boolean }

let now: TextMotion | null = null;
export function setTextMotion(t: TextMotion | null) { now = t; }
export const textMotionNow = () => now;

/** Draws the lines unit by unit. `place(i)` gives line i's x (its left edge, center or right edge by `align`) and
 *  its top. Returns false, having drawn nothing, when the text is at rest (or there is no animator): the caller then
 *  draws the lines its usual way. The context's fill color is the plain words'. */
export function drawMotionLines(g: Ctx, lines: string[], place: (i: number) => [number, number], align: 'left' | 'center' | 'right', font: string, panel: string, warm: WarmInk | undefined, t: TextMotion | null = now): boolean {
  if (!t || !lines.length) return false;
  const segs = lines.map((l) => (hasMarks(l) ? splitMarks(l) : [{ t: l, mark: false as boolean, kind: undefined as string | undefined }]));
  const frame = textAt(segs.flat().map((s) => s.t), t.age, t.look, t.reduced);
  if (frame.done) return false;
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16), plain = g.fillStyle, a0 = g.globalAlpha, w = warm ?? warmInkFor(panel);
  g.save();
  g.textAlign = 'left';
  let k = 0;
  lines.forEach((_l, i) => {
    const [x, y] = place(i), widths = segs[i].map((s) => { g.font = s.mark ? boldOf(font) : font; return g.measureText(s.t).width; });
    const total = widths.reduce((a, b) => a + b, 0);
    let cx = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
    segs[i].forEach((s, j) => {
      const units = frame.lines[k++];
      g.font = s.mark ? boldOf(font) : font;
      if (s.kind === '=') {
        // the tint behind a stressed word comes in with the word's first unit
        g.globalAlpha = a0 * (units.find((u) => u.text.trim())?.alpha ?? 1);
        g.fillStyle = w.tint; g.fillRect(cx - size * 0.15, y - size * 0.05, widths[j] + size * 0.3, size * 1.2);
      }
      g.fillStyle = s.kind === '=' ? plain : s.kind === '!' ? w.ink : s.mark ? markColorFor(panel) : plain;
      for (const u of units) {
        if (u.alpha <= 0 || !u.text.trim()) continue;
        g.globalAlpha = a0 * u.alpha;
        g.fillText(u.text, cx + g.measureText(s.t.slice(0, u.start)).width, y + u.dy * size);
      }
      cx += widths[j];
    });
  });
  g.restore();
  return true;
}
