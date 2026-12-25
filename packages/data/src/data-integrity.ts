// X4 / 2.34: the hashes the pipeline writes are now also READ in the viewer. core/file-digest.ts had the check
// (SHA-256 through Web Crypto, the pipeline's 16 hex characters) but nothing called it. This runs it on a place's
// whole-file data (GeoJSON, JSON, CSV: what the map downloads whole) once its manifest is loaded, and keeps the result
// per file, so a layer whose bytes are not the verified ones can be reported instead of drawn as if it were the data.
// PMTiles are read in byte ranges and never whole in the viewer: they are checked on the served host by
// tools/integrity/verify-served.mjs (the release checklist), not here. Off by default (it downloads each file once
// more, from the browser cache when it is warm): on with ?f=verify-data or a build with VITE_VERIFY_DATA=1. A mismatch
// is a console warning and an entry in `integrityOf(place)`; the layer card's text comes from file-digest.ts
// `unavailableText`.
import { checkDigest, type DigestCheck } from './file-digest';
import type { Manifest } from './manifest';

export const VERIFY_FLAG = 'verify-data';
const WHOLE = /\.(geojson|json|csv|txt)$/i;

export interface FileIntegrity { layer: string; file: string; check: DigestCheck | { ok: false; reason: 'unreachable' } }
const results = new Map<string, FileIntegrity[]>();

/** Is the check on for this visit / build? */
export function verifyOn(search: string = typeof location !== 'undefined' ? location.search : '', env: Record<string, unknown> = import.meta.env): boolean {
  if (env.VITE_VERIFY_DATA === '1') return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase()).includes(VERIFY_FLAG);
}

/** The whole-file entries of a manifest: [layer, file name, digest]. */
export function wholeFiles(manifest: Manifest): [string, string, string][] {
  return Object.entries(manifest).flatMap(([layer, e]) => Object.entries(e.files ?? {}).filter(([n]) => WHOLE.test(n)).map(([n, d]) => [layer, n, d] as [string, string, string]));
}

/** Checks every whole file of a place against its manifest; `url(layer, name)` the candidate URLs in the pipeline's
 *  lookup order (<place>/<name>, <place>/<layer>/<name>). Resolves to the results, also kept for integrityOf. */
export async function verifyPlace(placeId: string, manifest: Manifest, url: (layer: string, name: string) => string[], get: (u: string) => Promise<ArrayBuffer | null> = fetchBytes): Promise<FileIntegrity[]> {
  const out: FileIntegrity[] = [];
  for (const [layer, file, digest] of wholeFiles(manifest)) {
    let bytes: ArrayBuffer | null = null;
    for (const u of url(layer, file)) { bytes = await get(u); if (bytes) break; }
    const check: FileIntegrity['check'] = bytes ? await checkDigest(bytes, digest) : { ok: false, reason: 'unreachable' };
    out.push({ layer, file, check });
    if (!check.ok && check.reason === 'changed') console.warn(`[data] ${placeId}/${layer}/${file}: the bytes served are not the ones the manifest verified`);
  }
  results.set(placeId, out);
  return out;
}

/** The last check of a place (empty when it was not run). */
export const integrityOf = (placeId: string): FileIntegrity[] => results.get(placeId) ?? [];
/** The layers of a place with at least one file that failed (changed: not the verified bytes). */
export const changedLayers = (placeId: string): string[] => [...new Set(integrityOf(placeId).filter((r) => !r.check.ok && r.check.reason === 'changed').map((r) => r.layer))];

async function fetchBytes(u: string): Promise<ArrayBuffer | null> {
  try { const r = await fetch(u); return r.ok ? await r.arrayBuffer() : null; } catch { return null; }
}
