// Duotone: the frame's brightness mapped onto two colours, dark to light. Live as an SVG filter on the map, and the
// same mapping in each export frame.

export const DUOTONES = {
  'pink-sunset': ['#513522', '#ebdaa4'],
  seafoam: ['#6d4563', '#a6c397'],
  'purple-light': ['#9698df', '#d5f0fb'],
} as const;

export const DUOTONE = {
  preset: 'off' as 'off' | keyof typeof DUOTONES | 'custom',
  dark: '#1163ac',
  light: '#487e85',
  /** 1 = the full duotone, 0 = the map as drawn. */
  strength: 1,
};
export type DuotoneLook = typeof DUOTONE;

const rgb = (hex: string): [number, number, number] => { const v = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as [number, number, number]; };

/** The two colours (0..1 RGB), or null when off. */
export function duotoneColors(look: DuotoneLook): [[number, number, number], [number, number, number]] | null {
  if (look.preset === 'off') return null;
  const [d, l] = look.preset === 'custom' ? [look.dark, look.light] : DUOTONES[look.preset];
  return [rgb(d), rgb(l)];
}

/** One pixel: its brightness (Rec. 709) along dark -> light, mixed with the original by the strength. */
export function duotonePixel(r: number, g: number, b: number, c: NonNullable<ReturnType<typeof duotoneColors>>, strength = 1): [number, number, number] {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [0, 1, 2].map((k) => { const v = c[0][k] + (c[1][k] - c[0][k]) * y; const o = [r, g, b][k]; return o + (v - o) * strength; }) as [number, number, number];
}

/** The SVG filter's per-channel tables (feFuncR / G / B tableValues), strength included. */
export function duotoneTables(c: NonNullable<ReturnType<typeof duotoneColors>>): [string, string, string] {
  return [0, 1, 2].map((k) => `${c[0][k].toFixed(3)} ${c[1][k].toFixed(3)}`) as [string, string, string];
}
