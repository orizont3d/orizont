// The base map's low-zoom tiles (z0 to z3, the whole planet, 85 tiles) asked for once, as soon as a story opens, so
// they sit in the browser's cache before the camera reaches the globe. MapLibre then draws them from the cache in
// the first frames of the fly-out. The export waits for the map on every frame anyway; this is for Play and slower
// machines. Best effort: a failed tile is simply not cached.
import type { Map as MLMap } from 'maplibre-gl';

/** Only plain http(s) templates can be fetched. Pure. */
export const fetchable = (t: string) => /^https?:\/\//.test(t);

/** The tile URLs of z0 to `maxZ` for a `{z}/{x}/{y}` template (every tile of each level). Pure. */
export function planetTiles(template: string, maxZ = 3): string[] {
  const out: string[] = [];
  for (let z = 0; z <= maxZ; z++) {
    const n = 2 ** z;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) out.push(template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
  }
  return out;
}

const done = new WeakSet<MLMap>();
/** Ask for the vector sources' planet tiles once per map (a few at a time, so the map's own requests come first). */
export function prefetchGlobeTiles(m: MLMap, maxZ = 3) {
  if (done.has(m)) return;
  const templates: string[] = [];
  for (const src of Object.values(m.getStyle()?.sources ?? {})) {
    const s = src as { type?: string; tiles?: string[] };
    if (s.type === 'vector' && s.tiles?.[0]?.includes('{z}') && fetchable(s.tiles[0])) templates.push(s.tiles[0]);
  }
  // a source given by `url` (TileJSON) has its `tiles` on the loaded source object
  for (const id of Object.keys(m.getStyle()?.sources ?? {})) {
    const t = (m.getSource(id) as { tiles?: string[]; type?: string } | undefined);
    if (t?.type === 'vector' && t.tiles?.[0]?.includes('{z}') && fetchable(t.tiles[0]) && !templates.includes(t.tiles[0])) templates.push(t.tiles[0]);
  }
  if (!templates.length) return;
  done.add(m);
  const queue = templates.flatMap((t) => planetTiles(t, maxZ));
  const next = () => { const u = queue.shift(); if (!u) return; void fetch(u, { mode: 'cors', credentials: 'omit' }).catch(() => {}).finally(next); };
  for (let i = 0; i < 4; i++) next();
}
