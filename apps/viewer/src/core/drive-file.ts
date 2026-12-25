// A recorded drive as a file (save after driving, load to export the clip again without driving it again).
import type { Recording } from './drive';

const isPair = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === 'number' && Number.isFinite(n));

/** A recording read back from its JSON, or null when the text is not one (checked, never trusted as is). */
export function parseRecording(text: string): Recording | null {
  let o: unknown;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (!isPair(r.origin) || !['car', 'bike', 'plane'].includes(r.kind as string) || typeof r.rate !== 'number' || !(r.rate > 0)) return null;
  if (!Array.isArray(r.frames) || r.frames.length < 2) return null;
  const okFrame = (f: unknown) => !!f && typeof f === 'object' && ['x', 'y', 'alt', 'heading', 'speed'].every((k) => typeof (f as Record<string, unknown>)[k] === 'number');
  if (!r.frames.every(okFrame)) return null;
  if (r.finish !== undefined && !isPair(r.finish)) return null;
  if (r.inputs !== undefined && (!Array.isArray(r.inputs) || r.inputs.length !== r.frames.length)) return null;
  return r as unknown as Recording;
}

/** The file name: the place, the kind and the local time, e.g. cursa-cluj-napoca-car-2026-11-13-1245.json. */
export function recordingFileName(placeId: string, kind: string, d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `cursa-${placeId}-${kind}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}
