import { type Story } from '../stories';
import { hasEnding } from '../story-ending';
import { shortTurn } from './direct-view';
import { finalView, viewOfStep } from './pace-story';

/** How many times the camera's turn changes direction over the story's steps `idx` (the flights, the steps' own
 *  orbits and the fly-out to the north-up globe), from the steps' own views. */
export function reversalsOf(s: Story, idx: number[]): number {
  const turns: number[] = [];
  idx.forEach((i, j) => {
    const st = s.steps[i];
    if (j > 0) turns.push(shortTurn(viewOfStep(st)[3] - finalView(s.steps[idx[j - 1]])[3]));
    if (st.hold?.bearing) turns.push(st.hold.bearing);
  });
  if (hasEnding(s) && idx.length) turns.push(shortTurn(-finalView(s.steps[idx[idx.length - 1]])[3]));
  let n = 0, last = 0;
  for (const t of turns) if (Math.abs(t) >= 1) { if (last && Math.sign(t) !== last) n++; last = Math.sign(t); }
  return n;
}

/** The step that carries the story's number (a count from the manifest in its text), or -1. */
export function numberStepOf(s: Story): number {
  return s.steps.findIndex((st) => /\{[\w-]+\.count\}/.test(st.text.en));
}
