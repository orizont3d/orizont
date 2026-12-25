// Rings on the ground of the car park by VIVO!, three close ones running out as its asphalt starts to sink
// (core/park-grow.ts `asphalt` from 1 down), and one soft wide ring as its green completes (`hero` near 1): the cut's
// beat drawn instead of heard. Driven by the stage, so a frame is a function of the clip's time. Illustrative. Pure.
import { clamp01, smooth } from './park-fx-common';

export interface SinkRippleLook { enabled: boolean; /** The rings' reach (m). */ reach: number; width: number; color: string; doneColor: string }
export const SINK_RIPPLE: SinkRippleLook = { enabled: false, reach: 260, width: 9, color: '#e9f1ff', doneColor: '#c8f59a' };

/** The rings at a stage: radius (m), opacity, and whether it is the "done" ring. */
export function ripplesAt(asphalt: number, hero: number, look: Pick<SinkRippleLook, 'reach'>): { r: number; a: number; done: boolean }[] {
  const out: { r: number; a: number; done: boolean }[] = [];
  const sink = 1 - asphalt;
  if (asphalt > 0.001 || sink > 0) for (let k = 0; k < 3; k++) {
    const u = clamp01((sink - k * 0.08) / 0.55);
    if (u > 0 && u < 0.999) out.push({ r: look.reach * (0.1 + 0.9 * smooth(u)), a: 0.8 * Math.pow(1 - u, 1.3), done: false });
  }
  const v = clamp01((hero - 0.9) / 0.1);
  if (v > 0 && v < 0.999) out.push({ r: look.reach * 1.4 * smooth(v), a: 0.6 * Math.sin(Math.PI * v), done: true });
  return out;
}

export const sinkRippleNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Undele de pe sol marchează momentele schimbării, în locul sunetului (ilustrativ).' : 'The rings on the ground mark the change\'s moments in place of a sound (illustrative).';
