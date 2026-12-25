

/** The camera's speed limits in every clip, one set: zoom levels a second, degrees of bearing and of
 *  pitch a second, and the centre's slide across the frame in pixels a second (the map's own pixels, 512 px tiles, as
 *  the 1920 x 1080 frame draws them: 600 px is under a third of its width; a zoom of 1 level a second moves the frame's
 *  edge about as fast). A flight or a hold that would go faster is
 *  given more time (paceStory); a cut drops or shortens steps instead (cutStory). */
export const CAMERA_CAPS = { zoom: 1, bearing: 20, pitch: 12, pan: 600 } as const;

/** The centre in world pixels at zoom z (Web Mercator, 512 px tiles). */
function worldPx(lng: number, lat: number, z: number): [number, number] {
  const size = 512 * 2 ** z, y = Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
  return [((lng + 180) / 360) * size, ((1 - y / Math.PI) / 2) * size];
}
/** How far the camera moves between two views, in each capped quantity: zoom levels, degrees of bearing (the short
 *  way) and of pitch, and the centre's slide in pixels at the nearer of the two zooms. */
export function cameraDelta(a: readonly number[], b: readonly number[]) {
  const z = Math.max(a[2], b[2]);
  const p = worldPx(a[0], a[1], z), q = worldPx(b[0], b[1], z);
  return { zoom: Math.abs(b[2] - a[2]), bearing: Math.abs(((b[3] - a[3] + 540) % 360) - 180), pitch: Math.abs(b[4] - a[4]), pan: Math.hypot(q[0] - p[0], q[1] - p[1]) };
}
