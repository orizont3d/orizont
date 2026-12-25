
/** What a tileset layer counts while it runs (both paths fill the same fields). */
export interface TilesCounters {
  /** Tiles the renderer wants drawn this frame. */
  visible: number;
  /** Tiles held: the visible ones plus the ancestors and the cached ones still in use. */
  resident: number;
  /** Tile contents parsed since the layer started. */
  parsed: number;
  /** The deepest level reached (the root is 0). */
  maxDepth: number;
  /** Points in the loaded point tiles (0 for meshes). */
  points: number;
  /** 0..1 over the tiles queued for the current view. */
  progress: number;
  /** Tiles that failed to load. */
  errors: number;
  /** Frames the camera could not be measured and the tiles were not updated. */
  skipped: number;
}

export const emptyCounters = (): TilesCounters => ({ visible: 0, resident: 0, parsed: 0, maxDepth: 0, points: 0, progress: 0, errors: 0, skipped: 0 });

/** The part of a PerformanceResourceTiming the byte count reads. */
export interface ResourceEntry { name: string; transferSize?: number; encodedBodySize?: number }

/** Bytes pulled for the requests under `base` (the tileset's folder): transferSize, or the encoded body for a cache
 *  hit or a cross-origin answer without Timing-Allow-Origin (then 0 too: counted as `opaque`, said on the bench). */
export function wireBytes(entries: readonly ResourceEntry[], base: string): { bytes: number; requests: number; opaque: number } {
  let bytes = 0, requests = 0, opaque = 0;
  for (const e of entries) {
    if (!e.name.startsWith(base)) continue;
    requests++;
    const n = (e.transferSize || 0) || (e.encodedBodySize || 0);
    if (!n) opaque++;
    bytes += n;
  }
  return { bytes, requests, opaque };
}

/** The folder of a tileset's url (its tiles are fetched under it); the url itself without a slash. */
export function tilesetBase(url: string, origin: string): string {
  const u = new URL(url, origin);
  u.search = '';
  u.hash = '';
  const s = u.href;
  return s.slice(0, s.lastIndexOf('/') + 1);
}

/** The resource-timing buffer holds 250 entries by default; a tileset refining fills it in seconds and the byte
 *  count then stops in silence. The bench raises it before the map starts. */
export const RESOURCE_BUFFER = 20_000;

/** A frame-rate window: `tick(now)` per animation frame, the rate over the last `windowMs`, null before a full one. */
export class FpsWindow {
  private times: number[] = [];
  private windowMs: number;
  constructor(windowMs = 1000) { this.windowMs = windowMs; }
  tick(now: number): number | null {
    this.times.push(now);
    while (this.times.length > 2 && now - this.times[0] > this.windowMs) this.times.shift();
    const span = now - this.times[0];
    return span >= this.windowMs * 0.9 && this.times.length > 1 ? ((this.times.length - 1) * 1000) / span : null;
  }
}

/** Bytes for a person: kB under a megabyte, MB with one decimal above. */
export const formatBytes = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} kB` : `${n} B`);
