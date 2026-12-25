import type { TiltShiftLook } from '../core/tilt-shift';
import { drawTiltShift } from './tilt-shift-draw';
import { drawDuotone, drawGrade, grainCanvas } from './grade-draw';
import { duotoneColors, type DuotoneLook } from '../core/duotone';
import { GRADE, gradeOn, type GradeLook } from '../core/grade';
import { filmGradeOf } from '../core/film-grade';
import { GradePass } from './grade-gl';

export interface FrameLook {
  tilt: TiltShiftLook | null;
  scratch: OffscreenCanvas | null;
  film: GradeLook | null;
  grain: OffscreenCanvas | null;
  gradePass: GradePass | null;
  filmParams: ReturnType<typeof filmGradeOf>;
  overlay: GradeLook | null;
}

/** Once per clip, for a w x h frame: the tilt-shift's scratch canvas, the grain, the film grade's GPU pass (null without
 *  WebGL: the caller says so), the CSS-filter grade kept for the vignette and grain when the film grade runs. */
export function prepareFrameLook(w: number, h: number, o: { tiltShift?: TiltShiftLook; grade?: GradeLook; filmGrade?: boolean }): FrameLook {
  const { tiltShift, grade, filmGrade } = o;
  const tilt = tiltShift?.enabled ? tiltShift : null;
  const scratch = tilt ? new OffscreenCanvas(w, h) : null;
  const film = grade && gradeOn(grade) ? grade : null;
  const grain = film ? grainCanvas() : null;
  // The film grade replaces the CSS-filter grade (LUT, exposure, warmth); the vignette and the grain stay on top.
  const gradePass = filmGrade ? GradePass.create(w, h) : null;
  const filmParams = filmGradeOf(grade ?? GRADE);
  const overlay = film && gradePass ? { ...film, lut: '' as const, exposure: 1, warmth: 0 } : film;
  return { tilt, scratch, film, grain, gradePass, filmParams, overlay };
}

/** The map frame laid on the clip: through the tilt-shift when on, as is otherwise. */
export function drawMapFrame(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, still: CanvasImageSource, w: number, h: number, L: Pick<FrameLook, 'tilt' | 'scratch'>): void {
  if (L.tilt && L.scratch) drawTiltShift(g, still, w, h, L.tilt, L.scratch); else g.drawImage(still, 0, 0);
}

/** The duotone on the map (before the paper, the grade and the cards). */
export function drawDuotoneLook(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, duotone: DuotoneLook | undefined): void {
  const duo = duotone ? duotoneColors(duotone) : null;
  if (duo && duotone) drawDuotone(g, w, h, duo, duotone.strength);
}

/** The grade on the map, under the cards (they stay clean). `ungrade` (0..1): the plain frame laid back over it at
 *  that opacity (the export's fly-out); `frame`: the grain's frame number. */
export function drawGradeLook(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, L: Pick<FrameLook, 'gradePass' | 'filmParams' | 'overlay' | 'grain'>, frame: number, ungrade: number): void {
  const { gradePass, filmParams, overlay, grain } = L;
  const plain = ungrade > 0 ? (() => { const c = new OffscreenCanvas(w, h); c.getContext('2d')!.drawImage(g.canvas, 0, 0); return c; })() : null;
  if (gradePass) g.drawImage(gradePass.apply(g.canvas, filmParams), 0, 0);
  if (overlay && grain) drawGrade(g, w, h, overlay, frame, grain);
  if (plain) { g.save(); g.globalAlpha = ungrade; g.drawImage(plain, 0, 0); g.restore(); }
}
