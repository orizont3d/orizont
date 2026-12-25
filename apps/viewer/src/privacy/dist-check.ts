// The rule comes from schemas/public-position.vectors.json; when the app rule and the vectors disagree the check
// refuses to pass. Pure: the files come in as text (scripts/check-public-position.mts walks dist-public and calls it,
// in check:public).
import { PERSON_LINKED, PUBLIC_POSITION, guardProblems } from './public-position';

export interface PositionVectors { res: number; kMin: number; cellOf: { lat: number; lng: number; cell: string }[] }
export interface DistFile { path: string; text: string }
export interface DistPositionReport { checked: number; personLinked: string[]; problems: string[] }

const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** The published files that can carry positions: GeoJSON (and lines), JSON, and any file the person-linked table names. */
export const isPositionCandidate = (path: string) => /\.(geojson|geojsonl|json)$/i.test(path) || baseName(path) in PERSON_LINKED;

type Collection = { type?: string; features?: { type?: string; properties?: Record<string, unknown> | null; geometry?: { type?: string; coordinates?: unknown } | null }[] };

function collectionOf(path: string, text: string): Collection | null {
  if (/\.geojsonl$/i.test(path)) {
    const features = text.split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
    return { type: 'FeatureCollection', features };
  }
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  if (v && typeof v === 'object' && (v as Collection).type === 'FeatureCollection' && Array.isArray((v as Collection).features)) return v as Collection;
  return null;
}

export function distPositionProblems(files: readonly DistFile[], v: PositionVectors): DistPositionReport {
  const problems: string[] = [];
  if (v.res !== PUBLIC_POSITION.res || v.kMin !== PUBLIC_POSITION.kMin) {
    problems.push(`the app rule (res ${PUBLIC_POSITION.res}, k ${PUBLIC_POSITION.kMin}) and the schema vectors say res ${v.res}, k ${v.kMin}: one of them changed alone`);
  }
  // The guard itself, on the vectors: an exact person point must fail, its cell must pass (a broken guard never passes).
  for (const c of v.cellOf ?? []) {
    const raw = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lng, c.lat] }, properties: { n: v.kMin } }] };
    if (!guardProblems('species-ebird.geojson', raw, true, v.kMin).length) problems.push(`the guard lets the vectors' exact point ${c.lat}, ${c.lng} through`);
  }
  const personLinked: string[] = [];
  let checked = 0;
  for (const f of files) {
    if (!isPositionCandidate(f.path)) continue;
    const name = baseName(f.path);
    const mode = PERSON_LINKED[name]?.mode;
    if (mode) personLinked.push(f.path);
    if (mode === 'exempt') continue;
    if (mode === 'withhold') { problems.push(...guardProblems(name, { features: [] }, true, v.kMin).map((p) => `${f.path}: ${p}`)); continue; }
    const fc = collectionOf(f.path, f.text);
    if (!fc) { if (mode) problems.push(`${f.path}: a person-linked layer that is not a readable FeatureCollection`); continue; }
    checked++;
    const found = guardProblems(name, fc, !!mode, v.kMin);
    if (found.length && !mode) personLinked.push(f.path);
    problems.push(...found.map((p) => `${f.path.slice(0, f.path.length - name.length)}${p}`));
  }
  return { checked, personLinked: personLinked.sort(), problems };
}
