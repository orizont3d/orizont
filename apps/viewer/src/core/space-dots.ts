// The count is data, the grid's layout is not (a car park's real shape is not drawn). Pure.
export interface SpaceDotsLook { enabled: boolean; /** Grid spacing and dot size (m). */ spacing: number; size: number; /** Spaces lit per second (all at once under reduced motion). */ rate: number; ground: string; off: string; missing: string }
export const SPACE_DOTS: SpaceDotsLook = { enabled: false, spacing: 9, size: 7, rate: 500, ground: '#9be07a', off: '#8fc3ff', missing: '#b7bcc6' };

/** The dots of a car park of `spaces`: a square grid (rows of ceil(sqrt(n))) centred on 0, 0, spacing m apart. */
export function spaceGrid(spaces: number, spacing: number): [number, number][] {
  const n = Math.max(0, Math.round(spaces)), cols = Math.ceil(Math.sqrt(n));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) out.push([((i % cols) - (cols - 1) / 2) * spacing, (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * spacing]);
  return out;
}

/** Which of the colours a car park's dots take. */
export const spaceKind = (p: { in_osm: boolean; ground: boolean | null }): 'ground' | 'off' | 'missing' => (!p.in_osm ? 'missing' : p.ground ? 'ground' : 'off');

export const spaceDotsNote = (lang: 'en' | 'ro', n: number) => lang === 'ro'
  ? `Locurile: ${n.toLocaleString('ro-RO')} de puncte, câte unul pentru fiecare loc din parcările cu bariere ale Primăriei (data.gov.ro, CC BY 4.0); verde la sol, albastru subteran / etaje, gri lipsă din OSM; așezarea în grilă e ilustrativă.`
  : `The spaces: ${n.toLocaleString('en-GB')} dots, one per space of the city hall's car parks with barriers (data.gov.ro, CC BY 4.0); green at ground level, blue underground / floors, grey missing from OSM; the grid layout is illustrative.`;
