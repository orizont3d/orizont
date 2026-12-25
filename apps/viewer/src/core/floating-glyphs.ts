// A light dust of small technical glyphs (rings and crosses) drifting over the city while it turns green
// (core/park-grow.ts `city`): the lab's signature on the data step. Decorative, no data; said in the note. Pure.
import { frac, rnd } from './park-fx-common';

export interface FloatingGlyphsLook { enabled: boolean; count: number; /** The box they drift in (m, side) and their height band (m). */ box: number; low: number; high: number; size: number; color: string; opacity: number }
export const FLOATING_GLYPHS: FloatingGlyphsLook = { enabled: false, count: 260, box: 9000, low: 120, high: 420, size: 26, color: '#dff3ff', opacity: 0.4 };

/** Glyph i at t: x, y (m from the hero), z (m), which glyph (0 ring, 1 cross), its opacity's twinkle (0..1). */
export function glyphAt(i: number, t: number, look: Pick<FloatingGlyphsLook, 'box' | 'low' | 'high'>): { x: number; y: number; z: number; kind: 0 | 1; tw: number } {
  const drift = t * (4 + 6 * rnd(i + 1, 1));
  return {
    x: (frac(rnd(i + 1, 2) + drift / look.box) - 0.5) * look.box,
    y: (rnd(i + 1, 3) - 0.5) * look.box + Math.sin(t * 0.2 + i) * 20,
    z: look.low + (look.high - look.low) * rnd(i + 1, 4) + Math.sin(t * 0.3 + i * 0.7) * 10,
    kind: rnd(i + 1, 5) < 0.5 ? 0 : 1,
    tw: 0.6 + 0.4 * Math.sin(t * (0.8 + rnd(i + 1, 6)) + i),
  };
}

export const floatingGlyphsNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Glifele plutitoare sunt decorative: nu poartă date.' : 'The floating glyphs are decorative: they carry no data.';
