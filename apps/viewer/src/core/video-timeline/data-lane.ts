import { FADE } from './year-at';
import { type Story } from '../stories';
import { numberStartsAt } from './cards-at';
import { landsAt } from './windup-at';
import { kitChartCard } from '../bistro-style';

/** The clip's data elements (one idea per frame): at most one of the number, the comparison, the
 *  fact, the conclusion band and a step's chart on screen at a time, beside the step card, the legend and the source. */
export type DataKind = 'number' | 'compare' | 'fact' | 'conclusion' | 'chart' | 'big';
export interface DataSlot { kind: DataKind; start: number; end: number; /** The chart's or the big words' step. */ step?: number; /** The chart joined with the step before / after (no fade at that boundary). */ joinIn?: boolean; joinOut?: boolean }
/** The least a data element is shown once it starts (seconds); one that would get less is left out. */
const DATA_MIN = 3, DATA_LEAST = 1.5;
/** The video kit's chart card: seconds into its step it comes, and the least it stays whole (the card is static, nothing draws in). */
export const KIT_CHART_IN = 0.8, KIT_CHART_READ = 4;
/** the big words stay whole at least 1.2 s, longer for more words (their reading time). */
export const bigSeconds = (words: number) => Math.max(1.2, 0.4 * words + 0.4);
/** The big words' whole window: faded in, read, a breath, faded out. */
const bigWindow = (words: number) => FADE + bigSeconds(words) + 1 + FADE;

/** The one lane the data elements share: each wants its time (the series rhythm of cardsAt for the cards, its whole
 *  step for a chart, from `chartFrom(i)`; the step's big words, from `bigFrom(i)`, their reading time), they come in
 *  the order they want to start (the big words, then a chart, then a card wanting the same moment), each starts once
 *  the one before has had its 3 s (or all it could; the big words their whole window), and ends where the next starts.
 *  Contiguous windows, so the one fades out (FADE) before the next fades in: never two readable at once. A chart and
 *  the big words come only once the step's camera has landed, and are gone before it leaves (they never leave their
 *  step); a chart left with under 1.5 s, or big words with less than their reading time, are left out. */
export function dataLane(clip: Story, total: number, asked: DataKind[], chartFrom?: (i: number) => number | null, bigFrom?: (i: number) => number | null): DataSlot[] {
  const hasCompare = asked.includes('compare');
  const n1 = hasCompare ? total * 0.65 : total * 0.8, c1 = hasCompare ? total * 0.85 : n1;
  const kit = kitChartCard(clip);
  const want: { kind: DataKind; anchor: number; limit: number; step?: number; order: number; least?: number }[] = [];
  const add = (kind: DataKind, a: number, b: number, order: number) => { if (asked.includes(kind) && b > a) want.push({ kind, anchor: a, limit: b, order }); };
  add('number', numberStartsAt(total), n1, 1);
  add('compare', total * 0.65, c1, 1);
  add('fact', c1, asked.includes('conclusion') ? total * 0.8 : total, 1);
  add('conclusion', total * 0.8, total, 1);
  let start = 0;
  clip.steps.forEach((st, i) => {
    const landed = start + landsAt(clip, i), end = start + st.duration;
    const big = bigFrom?.(i) ?? null, words = Math.max(0, ...Object.values(st.big ?? {}).map((t) => t.trim().split(/\s+/).filter(Boolean).length));
    if (big !== null && words && asked.includes('big')) {
      // `bigAt`, the big words no earlier than that, seconds into the step (after the line).
      const anchor = Math.max(landed, big, st.bigAt !== undefined ? start + st.bigAt : 0);
      want.push({ kind: 'big', step: i, anchor, limit: Math.min(end, anchor + bigWindow(words)), order: -1, least: 2 * FADE + bigSeconds(words) });
    }
    const chart = chartFrom?.(i) ?? null;
    // In the video kit (`clip.chartCard: 'kit'`) a chart card comes
    // 0.8 s into its step (not after the camera's landing) and stays to the step's end; nothing else of the lane cuts it.
    // 23:35 (the average's panel empty for 2 s in the MP4s): a step may set its own `chartIn` (seconds into the step).
    if (chart !== null && asked.includes('chart')) want.push({ kind: 'chart', step: i, anchor: kit ? Math.max(start + ((st as { chartIn?: number }).chartIn ?? KIT_CHART_IN), chart) : Math.max(landed, chart), limit: end, order: 0 });
    start = end;
  });
  want.sort((a, b) => a.anchor - b.anchor || a.order - b.order);
  const lane: DataSlot[] = [];
  let cursor = 0;
  for (const it of want) {
    const start = Math.max(it.anchor, cursor);
    // A card keeps its least time past its own window if pushed (within the clip); a chart and the big words never
    // leave their step.
    const own = it.kind === 'chart' || it.kind === 'big';
    const end = own ? it.limit : Math.min(total, Math.max(it.limit, start + DATA_MIN));
    if (end - start < (it.least ?? DATA_LEAST)) continue;
    lane.push({ kind: it.kind, start, end, ...(it.step !== undefined ? { step: it.step } : {}) });
    cursor = start + (it.kind === 'big' || (kit && it.kind === 'chart') ? end - start : Math.min(end - start, DATA_MIN));
  }
  for (let j = 0; j + 1 < lane.length; j++) lane[j].end = Math.min(lane[j].end, lane[j + 1].start);
  // A chart that the next or the
  // previous step shows too (the same chart id) is joined across the boundary: no fade there, only its lit point moves.
  const stepStart = (i: number) => clip.steps.slice(0, i).reduce((a, st) => a + st.duration, 0);
  for (const x of lane) {
    if (x.kind !== 'chart' || x.step === undefined) continue;
    const at = x.step;
    const id = clip.steps[at]?.chart;
    x.joinIn = !!id && clip.steps[at - 1]?.chart === id && lane.some((y) => y.kind === 'chart' && y.step === at - 1);
    x.joinOut = !!id && clip.steps[at + 1]?.chart === id && lane.some((y) => y.kind === 'chart' && y.step === at + 1);
    // Joined, the slot spans its whole step on that side (the camera's landing or the lane's cursor never delays it).
    if (x.joinIn) x.start = stepStart(x.step);
    if (x.joinOut) x.end = stepStart(x.step + 1);
  }
  // The last element stays to the clip's end when it is a card that reaches it (the conclusion's band).
  const last = lane[lane.length - 1];
  if (last && last.kind !== 'chart' && last.kind !== 'big' && last.end >= total - 1e-6) last.end = total + FADE;
  return lane.filter((x) => x.end - x.start >= DATA_LEAST);
}
