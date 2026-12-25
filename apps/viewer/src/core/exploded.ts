// The city in layers: the
// view's data as translucent sheets stacked in the air over the map, the map itself the bottom sheet (relief and
// basemap): green and water, then the streets, then the buildings, each labelled with what it is and where it comes
// from. The sheets rise apart and settle back on the animation clock (live and in a clip, the same), so "one engine,
// thirty layers" reads as a picture.

export const EXPLODED = {
  enabled: false,
  /** Height between two sheets, metres, when fully apart. */
  gap: 140,
  /** The square of the city taken, km a side, around the view's centre. */
  size: 1.6,
  /** Seconds of one cycle (together, apart, held, together); 0 = stay apart. */
  cycle: 10,
  /** The sheets' own plate (a pane of glass under each), its opacity. */
  plate: 0.14,
  /** Labels on the sheets. */
  labels: true,
};
export type ExplodedLook = typeof EXPLODED;

const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** How far apart the sheets are at `t` seconds (0 together, 1 fully apart): a cycle of together (10%), rising (25%),
 *  held apart (40%), settling (25%); with no cycle, apart. */
export function explodedAt(look: Pick<ExplodedLook, 'cycle'>, t: number): number {
  if (look.cycle <= 0) return 1;
  const p = (((t % look.cycle) + look.cycle) % look.cycle) / look.cycle;
  if (p < 0.1) return 0;
  if (p < 0.35) return smooth((p - 0.1) / 0.25);
  if (p < 0.75) return 1;
  return 1 - smooth((p - 0.75) / 0.25);
}

/** The sheets, bottom up (the map is sheet 0): their label and source line. */
export const SHEETS = [
  { id: 'map', ro: 'RELIEF ȘI HARTA DE BAZĂ', en: 'RELIEF AND BASEMAP', src: 'Copernicus GLO-30 · OpenFreeMap' },
  { id: 'green', ro: 'VERDE ȘI APĂ', en: 'GREEN AND WATER', src: 'OpenStreetMap' },
  { id: 'streets', ro: 'STRĂZI', en: 'STREETS', src: 'OpenStreetMap' },
  { id: 'buildings', ro: 'CLĂDIRI', en: 'BUILDINGS', src: '' },
] as const;
