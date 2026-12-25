export type AircraftFamily = 'light' | 'small' | 'large' | 'vortex' | 'heavy' | 'rotor';

const BY_CATEGORY: Record<string, AircraftFamily> = { A1: 'light', A2: 'small', A3: 'large', A4: 'vortex', A5: 'heavy', A7: 'rotor' };
export const FAMILY_LABEL: Record<'ro' | 'en', Record<AircraftFamily, string>> = {
  ro: { light: 'avion ușor (sub 7 t)', small: 'avion mic (7-34 t)', large: 'avion de linie (34-136 t)', vortex: 'avion mare cu turbulență puternică (tip B757)', heavy: 'avion greu (peste 136 t)', rotor: 'elicopter' },
  en: { light: 'light aircraft (under 7 t)', small: 'small aircraft (7-34 t)', large: 'airliner (34-136 t)', vortex: 'large, high-vortex aircraft (B757 class)', heavy: 'heavy aircraft (over 136 t)', rotor: 'helicopter' },
};

export const familyOf = (category: string | null | undefined): AircraftFamily | null => (category ? BY_CATEGORY[category.toUpperCase()] ?? null : null);

/** A top-view silhouette as an SVG path in a 100 x 100 box, nose up, sized by family. */
export function silhouettePath(f: AircraftFamily): string {
  if (f === 'rotor') return 'M50 18 a12 12 0 1 1 -0.1 0 Z M48 42 h4 v40 h-4 Z M40 80 h20 v3 h-20 Z M5 28 L95 32 L95 34 L5 30 Z';
  const span = { light: 30, small: 36, large: 42, vortex: 44, heavy: 47 }[f], len = { light: 30, small: 36, large: 42, vortex: 44, heavy: 46 }[f];
  const y0 = 50 - len, y1 = 50 + len, wy = 50 - len * 0.1;
  const tail = span * 0.35;
  return `M50 ${y0} C53 ${y0 + 4} 53 ${y0 + 10} 53 ${y0 + 14} L53 ${wy} L${50 + span} ${wy + span * 0.45} L${50 + span} ${wy + span * 0.55} L53 ${wy + span * 0.3} L53 ${y1 - 10} L${50 + tail} ${y1 - 2} L${50 + tail} ${y1} L50 ${y1 - 3} L${50 - tail} ${y1} L${50 - tail} ${y1 - 2} L47 ${y1 - 10} L47 ${wy + span * 0.3} L${50 - span} ${wy + span * 0.55} L${50 - span} ${wy + span * 0.45} L47 ${wy} L47 ${y0 + 14} C47 ${y0 + 10} 47 ${y0 + 4} 50 ${y0} Z`;
}
