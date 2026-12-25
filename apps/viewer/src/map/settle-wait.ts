// What a frame of the export waits for besides the map's own sources. MapLibre's isSourceLoaded knows nothing of a
// custom layer that loads its own data (a 3D Tiles set in the map's context, three/pixel-cloud-layer.ts): such a
// layer registers here a test "still loading for this camera", by name, and map/exporter.ts settleOf waits for it as
// for a source (the same 15 s cap, the same "stuck" rule, its name in the console line). Without it a frame could be
// drawn with tiles missing: Play and the export would differ.
const waits = new WeakMap<object, Map<string, () => boolean>>();

/** Registers `busy` under `id` for map `m`; returns the function that takes it away. */
export function waitAlsoFor(m: object, id: string, busy: () => boolean): () => void {
  let w = waits.get(m);
  if (!w) { w = new Map(); waits.set(m, w); }
  w.set(id, busy);
  return () => { if (w!.get(id) === busy) w!.delete(id); };
}

/** The names of the registered layers still loading on map `m`. */
export function alsoLoading(m: object): string[] {
  const w = waits.get(m);
  if (!w) return [];
  return [...w].filter(([, busy]) => { try { return busy(); } catch { return false; } }).map(([id]) => id);
}
