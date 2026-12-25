export const CASLON = '"Libre Caslon Text", "Old Standard TT", Georgia, serif';

/** Where a longitude / latitude falls on the frame (Mercator, the camera looking straight down, north up): the frame's centre is the camera. Canvas px. */
export function project(lng: number, lat: number, cam: { lng: number; lat: number; zoom: number; mapScale?: number }, w: number, h: number): [number, number] {
  const k = (512 * 2 ** cam.zoom) / (cam.mapScale ?? 1), my = (la: number) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)) / (2 * Math.PI);
  return [w / 2 + ((lng - cam.lng) / 360) * k, h / 2 - (my(lat) - my(cam.lat)) * k];
}
