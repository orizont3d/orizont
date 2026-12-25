// The other place's warm
// dot on the end card's globe (New York from a globe centred on Cluj, 66 degrees away) sat on the limb, foreshortened
// to a yellow fleck. A dot stays only within `maxDeg` of great-circle distance from the globe's centre; beyond it the
// place is left off the end card (its dot and its name). Pure.

/** Great-circle distance between two [lng, lat], degrees. */
export function angleBetween(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, [l1, p1] = [a[0] * r, a[1] * r], [l2, p2] = [b[0] * r, b[1] * r];
  const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return (Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
}

/** The dots kept on a globe centred on `centre`: those within `maxDeg` of it (60: well inside the limb). */
export function limbCull<T extends { lng: number; lat: number }>(cities: T[], centre: [number, number], maxDeg = 60): T[] {
  return cities.filter((c) => angleBetween([c.lng, c.lat], centre) <= maxDeg);
}
