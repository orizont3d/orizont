// A 3D camera as the flat map sees it. A flat camera comes back unchanged.
import type { Camera } from './types';

export const FLAT_MAX_PITCH = 75;
/** The share of the tilt's foreshortening given back as zoom. */
export const FLAT_ZOOM_SHARE = 0.5;
const ZOOM_MIN = 0, ZOOM_MAX = 30;

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Zoom levels the flat view steps back for a view tilted `pitch` degrees (0 for a flat one). */
export function flatZoomDrop(pitch: number): number {
  const p = Math.min(FLAT_MAX_PITCH, Math.max(0, Math.abs(num(pitch, 0))));
  return FLAT_ZOOM_SHARE * Math.log2(1 / Math.cos((p * Math.PI) / 180));
}

/** The flat view of a camera: pitch 0, bearing 0, the zoom adjusted; never NaN (a broken value falls back to `fallback`). */
export function to2d(cam: Partial<Camera>, fallback: Camera = { lng: 0, lat: 0, zoom: 12, bearing: 0, pitch: 0 }): Camera {
  const zoom = num(cam.zoom, fallback.zoom) - flatZoomDrop(num(cam.pitch, 0));
  return {
    lng: num(cam.lng, fallback.lng),
    lat: Math.min(85, Math.max(-85, num(cam.lat, fallback.lat))),
    zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)),
    bearing: 0,
    pitch: 0,
  };
}

/** The same for a story's camera as written in its file: [lng, lat, zoom, bearing, pitch]. */
export function to2dTuple(cam: readonly number[]): [number, number, number, number, number] {
  const c = to2d({ lng: cam[0], lat: cam[1], zoom: cam[2], bearing: cam[3], pitch: cam[4] });
  return [c.lng, c.lat, c.zoom, 0, 0];
}

export function flatOptions<T extends object>(o: T): T {
  if (!o || typeof o !== 'object') return o;
  const out = { ...o } as T & { zoom?: number; pitch?: number; bearing?: number; elevation?: number; roll?: number };
  if (typeof out.zoom === 'number' && Number.isFinite(out.zoom) && typeof out.pitch === 'number') out.zoom = Math.max(ZOOM_MIN, out.zoom - flatZoomDrop(out.pitch));
  if ('pitch' in out) out.pitch = 0;
  if ('bearing' in out) out.bearing = 0;
  if ('roll' in out) out.roll = 0;
  delete out.elevation;
  return out;
}

export const FLAT_HOME: Camera = { lng: 25, lat: 45.9, zoom: 4.6, bearing: 0, pitch: 0 };

export function fitTarget<T extends { pitch?: number; bearing?: number; zoom?: number }>(target: T, lite: boolean, maxPitch: number): { target: T; raise: number | null } {
  const out = lite ? flatOptions(target) : { ...target };
  if (maxPitch === 0) { out.pitch = 0; return { target: out, raise: null }; }
  const p = out.pitch ?? 0;
  return { target: out, raise: p > maxPitch ? Math.min(110, p + 5) : null };
}
