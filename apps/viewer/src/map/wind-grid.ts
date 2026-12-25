// The files of a gridded wind set (data/wind-grid/<place>/<set>/, written by pipeline/sources/wind_grid.py), fetched
// once per page and read into a WindGrid (core/wind-grid.ts). A set that is missing, incomplete or not understood
// gives null: the layer then draws nothing (null over wrong), it does not fall back to the one point wind.
import { dataUrl } from '@orizont3d/data/data';
import { buildWindGrid, decodePng, frameFromPixels, windGridFramePath, windGridIndexPath, type WindGrid, type WindGridIndex } from '../core/wind-grid';

const sets = new Map<string, Promise<WindGrid | null>>();

async function read(placeId: string, set: string): Promise<WindGrid | null> {
  const r = await fetch(dataUrl(windGridIndexPath(placeId, set)));
  if (!r.ok) return null;
  const index = (await r.json()) as WindGridIndex;
  if (!index || !Array.isArray(index.frames) || !index.frames.length) return null;
  const frames = await Promise.all(index.frames.map(async (meta) => {
    const f = await fetch(dataUrl(windGridFramePath(placeId, set, String(meta.id))));
    if (!f.ok) return null;
    const px = await decodePng(new Uint8Array(await f.arrayBuffer()));
    return px.width === index.grid?.width && px.height === index.grid?.height ? frameFromPixels(meta, px) : null;
  }));
  return buildWindGrid(index, frames);
}

/** A set, fetched once per page (a failed read is not kept, so a later step may try again). */
export function loadWindGrid(placeId: string, set: string): Promise<WindGrid | null> {
  const key = `${placeId}/${set}`;
  let p = sets.get(key);
  if (!p) {
    p = read(placeId, set).catch(() => null);
    sets.set(key, p);
    void p.then((g) => { if (!g) sets.delete(key); });
  }
  return p;
}
