import { type Story } from '../stories';
import { stepAt } from './step-at';
import { clockShareCurve } from '../clock-curve';


const pad = (n: number) => String(n).padStart(2, '0');

/** The local clock (ISO without zone) at t: a step's own time, running to `t2` over the step, else the story's. */
export function clockAt(s: Story, t: number): string | undefined {
  const { i, start, d } = stepAt(s, t);
  const st = s.steps[i];
  const from = st.t ?? s.t;
  if (!from) return undefined;
  if (!st.t2) return from;
  const a = Date.parse(`${from}:00Z`), b = Date.parse(`${st.t2}:00Z`);
  // A time-lapse quick through the morning, slower towards the evening (core/clock-curve.ts)
  const k = clockShareCurve((t - start) / d, st.tSlow, (st as { tCurve?: [number, number][] }).tCurve);
  const x = new Date(a + (b - a) * k);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}T${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
}
