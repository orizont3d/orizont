// The video kit's
// colors, defined ONCE. The environment thread is one family of park greens told apart by LIGHTNESS: `dark` (Cluj-Napoca, its
// bars, its green areas, the environment petitions, the accent of the theme `civic-verde`) and `light` (Florești), each with a
// darker outline that carries the 3:1 contrast of a fill that is pale (WCAG 1.4.11), and `ramp` (the observations: number of
// species, light to dark). OTHER is the neutral gray, only for what is not the thread ("Other petitions").
// To change the green, change ACTIVE (and the theme's accent in themes/civic-verde/theme.json; a test keeps them equal).
export interface GreenPalette { dark: string; darkOutline: string; light: string; lightOutline: string; ramp: [string, string, string, string] }
export const PALETTES: Record<'A' | 'B' | 'C', GreenPalette> = {
  // A "park": fresh, a little toward yellow, far from the water's blue
  A: { dark: '#2F7D4A', darkOutline: '#1f5a35', light: '#A8D5A2', lightOutline: '#4d8f56', ramp: ['#E8F3DC', '#B9DDA6', '#74B26F', '#2F7D4A'] },
  // B "sage": more muted, elegant
  B: { dark: '#4F7F5C', darkOutline: '#37604a', light: '#B9D2B5', lightOutline: '#5f8a68', ramp: ['#EAF1E6', '#C9DCC5', '#8FB394', '#4F7F5C'] },
  // C "leaf" (the active one): more vivid
  C: { dark: '#3E9B3A', darkOutline: '#2c7a29', light: '#B8E0A0', lightOutline: '#478f36', ramp: ['#EAF6DF', '#B8E0A0', '#7CC06A', '#3E9B3A'] },
};
export const ACTIVE: keyof typeof PALETTES = 'C';   // "hai sa incercam frunza" (A and B stay as alternatives)
const P = PALETTES[ACTIVE];
export const ACCENT_GREEN = P.dark, ACCENT_GREEN_LIGHT = P.light;
export const KIT_GREEN = P.dark, KIT_GREEN_DARK = P.darkOutline, KIT_GREEN_LIGHT = P.light, KIT_GREEN_LIGHT_DARK = P.lightOutline, KIT_RAMP = P.ramp;
export const KIT_OTHER = '#5b6068', KIT_OTHER_DARK = '#2f3338';

/** The observations' ramp: species per hexagon at each of the four colors (the layer's stops, modules/_shared/species.ts). */
export const RAMP_STOPS = [5, 15, 35, 80] as const;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** The ramp's color for `species`, interpolated between the stops as the layer does (in RGB), clamped at the ends. */
export function rampColour(species: number): string {
  const v = Math.min(Math.max(species, RAMP_STOPS[0]), RAMP_STOPS[3]);
  let i = 0; while (i < 2 && v > RAMP_STOPS[i + 1]) i++;
  const t = (v - RAMP_STOPS[i]) / (RAMP_STOPS[i + 1] - RAMP_STOPS[i]), a = hex(KIT_RAMP[i]), b = hex(KIT_RAMP[i + 1]);
  return `#${a.map((x, k) => Math.round(x + (b[k] - x) * t).toString(16).padStart(2, '0')).join('')}`;
}

// The environment petitions by subtheme (grouped by hand
// from the title, pipeline/sources/petitions_declic.py SUBTHEMES), four greens told apart by hue AND lightness: trees and forests the kit's
// dark green, lakes and riverbanks a blue-green, waste an olive, the rest a light gray-green. CIEDE2000 between any two of the fills,
// normal vision / deutan / protan: >= 20 (checked 2026, the numbers in the commit). Each fill has a darker outline for the 3:1
// contrast of a pale fill on the light panel (WCAG 1.4.11). The pack and the step legend read this one table.
export type PetitionSubtheme = 'trees' | 'water' | 'waste' | 'other';
export const KIT_SUBTHEME: Record<PetitionSubtheme, { fill: string; outline: string }> = {
  trees: { fill: KIT_GREEN_DARK, outline: '#1a4d18' },
  water: { fill: '#3a9fa0', outline: '#226566' },
  waste: { fill: '#b5b83a', outline: '#6b6d1f' },
  other: { fill: '#c9d3c0', outline: '#6d7867' },
};
