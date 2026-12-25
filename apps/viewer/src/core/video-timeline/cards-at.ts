import { type CardKind } from '../series-cards';
import { FADE, window_ } from './year-at';

/** When the big number card comes in. */
export const numberStartsAt = (total: number) => total * 0.4;

export function cardsAt(t: number, total: number, asked: CardKind[], hookSeconds = 2): Record<CardKind | 'source', number> {
  const on = (k: CardKind, a: number, b: number) => (asked.includes(k) ? window_(t, a, b) : 0);
  const hasCompare = asked.includes('compare');
  // One card at a time in the lower part: number, then the comparison, then the fact.
  const n1 = hasCompare ? total * 0.65 : total * 0.8;
  const c1 = hasCompare ? total * 0.85 : n1;
  return {
    title: on('title', 0, Math.min(3.5, total * 0.25)),
    number: on('number', numberStartsAt(total), n1),
    compare: on('compare', total * 0.65, c1),
    // F3: the conclusion band takes the last fifth; the fact ends where it starts.
    fact: on('fact', c1, asked.includes('conclusion') ? total * 0.8 : total + FADE),
    conclusion: on('conclusion', total * 0.8, total + FADE),
    // F3: the stamp of the date, hour and place in the first seconds.
    stamp: on('stamp', 0, Math.min(3.5, total * 0.3)),
    panel: on('panel', 0, total + FADE),
    cartouche: on('cartouche', 0, total + FADE),
    legend: on('legend', 0, total + FADE),
    clock: on('clock', 0, total + FADE),
    // The hook and the two-line credit belong to the first seconds; the standard source band takes over after.
    hook: on('hook', 0, Math.min(hookSeconds, total * 0.3)),
    credit: on('credit', 0, Math.min(3, total * 0.3)),
    source: 1,
  };
}
