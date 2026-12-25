// Which buildings the volumes layer keeps, and which it must draw from inside ("de ce dispare cladirea
// la zoom?", by the Somes at zoom 19.9, pitch 81: the 40 m horseshoe block in the middle vanished, its outline left on
// the ground). Two causes made pure here:
// - a piece was kept only when its FIRST vertex lay in the padded view: a big building reaching into the frame from
//   behind the camera's edge could drop out; now its bounding box is tested against the view;
// - up close and low, the eye stands inside a tall prism (12 m up at 19.9 / 81 degrees, under a 40 m roof): its walls
//   face outward, the front-face culling drops every one of them and the building vanishes. MapLibre's extrusions show
//   their inner faces there; the layer now draws the prisms holding the eye from inside too.
export type P = [number, number];

/** The (multi)polygon's bounding box overlaps the box [west, south, east, north]. */
export function polysInBox(polys: number[][][][], box: [number, number, number, number]): boolean {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polys) for (const [x, y] of poly[0] ?? []) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return w <= box[2] && e >= box[0] && s <= box[3] && n >= box[1];
}

/** The eye (local metres) inside the prism: within its footprint (outer ring, outside its holes) and between its foot
 *  and its roof, `margin` metres around them (the near plane reaches a little ahead of the eye). */
export function eyeInPrism(rings: P[][], z0: number, z1: number, eye: [number, number, number], margin = 2): boolean {
  if (eye[2] < z0 - margin || eye[2] > z1 + margin) return false;
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length - 1; j = i++) {
    if ((r[i][1] > eye[1]) !== (r[j][1] > eye[1]) && eye[0] < ((r[j][0] - r[i][0]) * (eye[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  if (c) return true;
  // or within `margin` of a wall (the near plane would cut it)
  for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
    const a = r[i], b = r[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((eye[0] - a[0]) * dx + (eye[1] - a[1]) * dy) / l2)) : 0;
    if (Math.hypot(eye[0] - a[0] - t * dx, eye[1] - a[1] - t * dy) < margin) return true;
  }
  return false;
}
