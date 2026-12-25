import { type Story } from '../stories';

/** The clip's thumbnail frame (not the first sequence): the last half second of the first step
 *  with a chart (the chart and its map complete), else the middle of the second step, else of the only one. */
export function thumbFrameOf(s: Story, fps: number): number {
  const starts: number[] = []; let acc = 0;
  for (const st of s.steps) { starts.push(acc); acc += st.duration; }
  const c = s.steps.findIndex((st) => st.chart);
  const t = c >= 0 ? starts[c] + Math.max(0, s.steps[c].duration - 0.5) : s.steps.length > 1 ? starts[1] + s.steps[1].duration / 2 : (s.steps[0]?.duration ?? 0) / 2;
  return Math.round(t * fps);
}
