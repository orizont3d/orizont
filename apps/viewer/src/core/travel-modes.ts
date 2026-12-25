// The travel modes in one bar: 1 on foot, 2 by car, 3 by bicycle,
// 4 by plane, each on its number key, and Esc back to the map. A mode the place lacks is left out, its key unused.
export type Travel = 'walk' | 'car' | 'bike' | 'plane';

/** The modes this place offers, in a fixed order, with their keys (the walk where the place has one, the bicycle
 *  where it has the streets layer). */
export function travelModes(hasWalk: boolean, hasBike = false): { id: Travel; key: string }[] {
  return [
    ...(hasWalk ? [{ id: 'walk' as const, key: '1' }] : []),
    { id: 'car', key: '2' },
    ...(hasBike ? [{ id: 'bike' as const, key: '3' }] : []),
    { id: 'plane', key: '4' },
  ];
}

/** The mode a key asks for, or null (a key of a mode the place lacks, or another key). */
export function travelForKey(key: string, hasWalk: boolean, hasBike = false): Travel | null {
  return travelModes(hasWalk, hasBike).find((m) => m.key === key)?.id ?? null;
}
