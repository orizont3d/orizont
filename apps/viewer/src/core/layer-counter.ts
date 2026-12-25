// The honest layer counter, "3 of 14 on", and how many of the ones on have nothing in view right now (a layer
// can be on and draw nothing here: the count of what it draws on screen is 0). A layer whose count is not measured
// (`counted: false`, or no count yet) is never called empty: null over wrong. Pure.
import type { Lang } from './types';

export interface CounterInput { available: { id: string; counted?: boolean }[]; activeIds: string[]; counts: Record<string, number> }
export interface LayerCounter { on: number; total: number; empty: number }

export function layerCounter({ available, activeIds, counts }: CounterInput): LayerCounter {
  const on = available.filter((m) => activeIds.includes(m.id));
  const empty = on.filter((m) => m.counted !== false && counts[m.id] === 0).length;
  return { on: on.length, total: available.length, empty };
}

export function layerCounterText(c: LayerCounter, lang: Lang): { short: string; long: string } {
  const pad = String(c.on).padStart(2, '0');
  const short = lang === 'ro' ? `${pad} din ${c.total} active` : `${pad} of ${c.total} on`;
  const tail = c.empty ? (lang === 'ro' ? `, ${c.empty} fără nimic în vedere` : `, ${c.empty} with nothing in view`) : '';
  return { short, long: short.replace(/^0/, '') + tail };
}
