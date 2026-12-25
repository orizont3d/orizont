// The fixed arc of a generated story (spec 4.2): five beats, 6-8 steps, each beat on one of the layout templates
// of tools/story-templates/layouts/, the climax (the reveal) between 40 % and 70 % of the clip, and the steps
// after it shorter than the mean of the steps before.

export type Beat = 'question' | 'context' | 'reveal' | 'compare' | 'how' | 'end';
export type Layout = 'cover-question' | 'hero-map-pill' | 'number-reveal' | 'map-chart-card' | 'clock-run' | 'globe-credits-end';

export interface ArcStep { beat: Beat; layout: Layout }

/** The climax window, on the reveal step's midpoint. */
export const CLIMAX = { min: 0.4, max: 0.7 } as const;
/** Seconds: the steps up to the climax, and the floor of every step after it (a short line read with its flight). */
export const DURATIONS = { question: 6, context: 8, reveal: 10, floor: 5.5 } as const;

/** The beats in order: 1 question, 1 context, 1 reveal, 1-2 comparisons, 0-1 "how we know", 1 end; 6 or 7 steps. */
export function beatsOf(revealLayout: Layout, compares: Layout[], how: boolean): ArcStep[] {
  const steps: ArcStep[] = [{ beat: 'question', layout: 'cover-question' }, { beat: 'context', layout: 'hero-map-pill' }, { beat: 'reveal', layout: revealLayout }];
  for (const l of compares) steps.push({ beat: 'compare', layout: l });
  if (how) steps.push({ beat: 'how', layout: 'hero-map-pill' });
  steps.push({ beat: 'end', layout: 'globe-credits-end' });
  return steps;
}

/** The durations: fixed up to the climax, then the same length for every later step, the longest that keeps the
 *  climax's midpoint at 42 % or later and stays under the mean of the steps before (to half seconds). */
export function durationsOf(arc: ArcStep[]): number[] {
  const at = arc.findIndex((s) => s.beat === 'reveal');
  const before = arc.slice(0, at + 1).map((s) => (s.beat === 'question' ? DURATIONS.question : s.beat === 'context' ? DURATIONS.context : DURATIONS.reveal));
  const sumBefore = before.reduce((a, b) => a + b, 0), mid = sumBefore - before[at] / 2, n = arc.length - at - 1;
  const meanBefore = sumBefore / before.length;
  const budget = (mid / 0.42 - sumBefore) / n;
  const after = Math.max(DURATIONS.floor, Math.floor(Math.min(meanBefore - 0.5, budget) * 2) / 2);
  return [...before, ...Array(n).fill(after)];
}

/** Arc problems (gate G4): the cover first, the end last, one reveal and one number-reveal at most, 6-8 steps, the
 *  climax's midpoint in 40-70 %, the steps after it shorter than the mean before. */
export function arcProblems(arc: ArcStep[], durations: number[]): string[] {
  const p: string[] = [];
  if (arc.length < 6 || arc.length > 8) p.push(`G4: ${arc.length} steps (6 to 8)`);
  if (arc[0]?.layout !== 'cover-question') p.push('G4: the first step is not cover-question');
  if (arc[arc.length - 1]?.layout !== 'globe-credits-end') p.push('G4: the last step is not globe-credits-end');
  if (arc.filter((s) => s.beat === 'reveal').length !== 1) p.push('G4: not exactly one reveal');
  if (arc.filter((s) => s.layout === 'number-reveal').length > 1) p.push('G4: number-reveal twice');
  const at = arc.findIndex((s) => s.beat === 'reveal');
  const total = durations.reduce((a, b) => a + b, 0), start = durations.slice(0, at).reduce((a, b) => a + b, 0);
  const share = (start + durations[at] / 2) / total;
  if (share < CLIMAX.min || share > CLIMAX.max) p.push(`G4: the climax at ${(share * 100).toFixed(1)} % (40 to 70)`);
  const meanBefore = (start + durations[at]) / (at + 1);
  durations.slice(at + 1).forEach((d, i) => { if (d >= meanBefore) p.push(`G4: step ${at + i + 2} lasts ${d} s, not under the mean before the climax (${meanBefore.toFixed(2)} s)`); });
  return p;
}

/** The climax's midpoint as a share of the clip. */
export function climaxShare(arc: ArcStep[], durations: number[]): number {
  const at = arc.findIndex((s) => s.beat === 'reveal'), total = durations.reduce((a, b) => a + b, 0);
  return (durations.slice(0, at).reduce((a, b) => a + b, 0) + durations[at] / 2) / total;
}
