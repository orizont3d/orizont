// The count per cell is data; where a dot sits inside its 1 km cell is not (placed at random, said in the note). Pure.
import { rnd } from './park-fx-common';

export interface BreathingDensityLook { enabled: boolean; perDot: number; size: number; color: string; /** Breath period (s). */ period: number; /** Shown with the city's green (true) or always. */ withCity: boolean }
export const BREATHING_DENSITY: BreathingDensityLook = { enabled: false, perDot: 100, size: 16, color: '#ffd59a', period: 4.5, withCity: true };

/** Dots for the cells ([lng, lat] ring and residents): residents / perDot each (rounded), at random inside the cell's
 *  box (the cells are axis-near squares), the same for the same cell. */
export function densityDots(cells: { ring: number[][]; people: number }[], perDot: number): [number, number][] {
  const out: [number, number][] = [];
  cells.forEach((c, ci) => {
    const n = Math.round(Math.max(0, c.people) / perDot);
    const xs = c.ring.map((p) => p[0]), ys = c.ring.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let k = 0; k < n; k++) out.push([x0 + rnd(ci * 7919 + k + 1, 1) * (x1 - x0), y0 + rnd(ci * 7919 + k + 1, 2) * (y1 - y0)]);
  });
  return out;
}

/** A dot's breath at `t` (0..1): a slow wave outward from the centre (`dist` m), so the city breathes as one. */
export const breathAt = (dist: number, t: number, period: number) => 0.5 + 0.5 * Math.sin(((t / period) - dist / 3000) * Math.PI * 2);

export const breathingDensityNote = (lang: 'en' | 'ro', dots: number, perDot: number) => lang === 'ro'
  ? `Locuitorii: ${dots} de puncte, unul la ${perDot} de locuitori din grila recensământului 2021 (Eurostat GISCO, 1 km, © Uniunea Europeană); locul punctului în celula lui e întâmplător.`
  : `The residents: ${dots} dots, one per ${perDot} residents of the 2021 census grid (Eurostat GISCO, 1 km, © European Union); where a dot sits in its cell is random.`;
