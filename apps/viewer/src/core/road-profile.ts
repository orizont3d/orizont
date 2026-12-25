// ONE source for a street's width, for the drawn asphalt (three/street-surface-layer.ts) and for every vehicle on it
// (three/cars-layer.ts through core/car-lanes.ts, and the story's queues and parked rows, set against the same
// numbers). A profile names a stretch (its class within `r` m of a point) and gives its whole carriageway width (the
// SUMO lanes and a parking lane each side) and its lanes' offsets from the axis, per direction. A roundabout (the
// street surface's `roundabouts`) makes its ring ways one-way, counter-clockwise, for the cars.

export interface RoadProfile { at: [number, number]; r: number; cls?: string; width: number; lanes?: number[] }
export interface RingSpec { at: [number, number]; r: number; hw: number }

let profiles: RoadProfile[] = [];
let rings: RingSpec[] = [];
let version = 0;

export function setRoadProfiles(p: RoadProfile[] | undefined, r: RingSpec[] | undefined): void {
  const next = JSON.stringify([p ?? [], r ?? []]);
  if (next === JSON.stringify([profiles, rings])) return;
  profiles = p ?? []; rings = r ?? []; version++;
}
export const roadProfilesVersion = () => version;

const metres = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

/** The profile of a way of class `cls` with a point within a profile's reach; undefined elsewhere. */
export function profileFor(cls: string, coords: [number, number][]): RoadProfile | undefined {
  if (!profiles.length || !coords.length) return undefined;
  // Any point within the reach (a tile's piece of a long way can have its middle far off while it runs through it).
  return profiles.find((p) => (!p.cls || p.cls === cls) && coords.some((c) => metres(c, p.at) <= p.r));
}

/** The ring a way belongs to (every point within the ring's outer edge), undefined otherwise. */
export function ringFor(coords: [number, number][]): RingSpec | undefined {
  if (!rings.length || coords.length < 2) return undefined;
  return rings.find((g) => coords.every((c) => metres(c, g.at) <= g.r + g.hw + 0.5));
}

/** A ring way as a counter-clockwise one-way line (reversed when drawn clockwise around the ring's centre). Pure. */
export function counterClockwise(coords: [number, number][], at: [number, number]): [number, number][] {
  let turn = 0;
  for (let i = 1; i < coords.length; i++) {
    const ax = coords[i - 1][0] - at[0], ay = coords[i - 1][1] - at[1], bx = coords[i][0] - at[0], by = coords[i][1] - at[1];
    turn += ax * by - ay * bx;
  }
  return turn >= 0 ? coords : [...coords].reverse();
}
