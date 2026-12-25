// One function from bytes to a clean layer, used by the Worker and by the tests (nothing in it touches the page).
// Moved to the public core. GeoJSON, CSV with coordinates, GPX and KML, in WGS 84 longitude / latitude only.
import { LIMITS, type Limits } from './limits';
import { epsgFromText, lonLatOnly, type Transform } from './crs';
import { bboxOf, buildFeatures, describeFields, geometryKind, newTally, plausible, statsIssues, type Ctx } from './features';
import { parseCsv } from './parse/csv';
import { parseGeoJson } from './parse/geojson';
import { parseGpx } from './parse/gpx';
import { parseKml } from './parse/kml';
import { extOf, sniff, type Kind } from './sniff';
import { UserDataError, type Format, type Issue, type IngestOptions, type IngestResult, type ParsedLayer, type RawFeature, type CrsInfo } from './types';

const dec = (b: Uint8Array) => new TextDecoder('utf-8').decode(b);
const baseName = (n: string) => n.replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,8}$/, '').slice(0, 80) || 'layer';

export interface Stage { format: Format; raws: RawFeature[]; epsg: number | null; how: CrsInfo['how']; extra: Issue[]; xyFields?: boolean; name?: string }
export type FromText = (text: string, kind: Kind, opts: IngestOptions, limits: Limits, name?: string) => Stage;

export interface IngestPlugins {
  /** A zip (a Shapefile, a KMZ, a zipped GeoJSON): read by the caller; without it a zip is refused (FORMAT_NOT_HERE). */
  zip?: (b: Uint8Array, limits: Limits, opts: IngestOptions, fromText: FromText) => Stage;
  /** The CRS the file names -> a transform to WGS 84, or null to refuse it; default: longitude / latitude only. */
  resolveCrs?: (epsg: number) => Transform | null;
  /** The refusal of a code `resolveCrs` does not know; default: CRS_NOT_HERE. */
  refuse?: (epsg: number) => UserDataError;
  /** No CRS stated and the numbers are not longitude / latitude; `hint` is 'stereo70' when they fit that grid. */
  needed?: (hint: string | undefined) => UserDataError;
  /** Info lines added to a layer read in this CRS. */
  notes?: (epsg: number) => Issue[];
}

const FREE: Required<Omit<IngestPlugins, 'zip'>> = {
  resolveCrs: lonLatOnly,
  refuse: (epsg) => new UserDataError('CRS_NOT_HERE', `EPSG:${epsg}`),
  needed: (hint) => new UserDataError('CRS_NOT_HERE', hint ?? 'none'),
  notes: () => [],
};

export const fromText: FromText = (text, kind, opts, limits, name) => {
  const extra: Issue[] = [];
  if (kind === 'json') { const p = parseGeoJson(text, limits.depth, opts.forceCrs != null); return { format: 'geojson', raws: p.features, epsg: p.epsg, how: p.epsg ? 'declared' : 'format', extra, name }; }
  if (kind === 'kml') return { format: 'kml', raws: parseKml(text, limits.depth), epsg: 4326, how: 'format', extra, name };
  if (kind === 'gpx') return { format: 'gpx', raws: parseGpx(text, limits.depth), epsg: 4326, how: 'format', extra, name };
  const r = parseCsv(text, { xField: opts.xField, yField: opts.yField, wktField: opts.wktField, maxRows: limits.features, maxDepth: limits.depth });
  if (r.badRows) extra.push({ code: 'CSV_BAD_ROWS', level: 'warning', n: r.badRows });
  // A CSV carries no CRS: the person's choice, else WGS 84 only when every pair is a valid lon / lat.
  return { format: 'csv', raws: r.features, epsg: opts.crs ?? null, how: opts.crs ? 'chosen' : 'wgs84-by-range', extra, xyFields: r.mode === 'xy', name };
};

const looksLonLat = (raws: RawFeature[]) => {
  let n = 0;
  for (const r of raws) {
    const g = r.geometry as { coordinates?: unknown } | null;
    const flat: number[] = [];
    const each = (a: unknown): void => { if (Array.isArray(a) && typeof a[0] === 'number') flat.push(a[0] as number, a[1] as number); else if (Array.isArray(a)) for (const x of a) each(x); };
    each(g?.coordinates);
    for (let i = 0; i < flat.length; i += 2) if (Math.abs(flat[i]) > 180 || Math.abs(flat[i + 1]) > 90) return false;
    if (++n > 5000) break;
  }
  return true;
};

/** Every sampled position fits the Stereo 70 grid of Romania (easting / northing in metres, either order): worth a suggestion, never applied. */
const looksStereo70 = (raws: RawFeature[]) => {
  let n = 0;
  const inBox = (a: number, b: number) => a >= 80_000 && a <= 1_050_000 && b >= 80_000 && b <= 950_000;
  for (const r of raws) {
    const flat: number[] = [];
    const each = (a: unknown): void => { if (Array.isArray(a) && typeof a[0] === 'number') flat.push(a[0] as number, a[1] as number); else if (Array.isArray(a)) for (const x of a) each(x); };
    each((r.geometry as { coordinates?: unknown } | null)?.coordinates);
    for (let i = 0; i < flat.length; i += 2) { if (!inBox(flat[i], flat[i + 1])) return false; n++; }
    if (n > 5000) break;
  }
  return n > 0;
};

/** The free reader: bytes (+ the file name, for the extension) -> a clean layer or the issues that refuse it. Never throws. */
export function ingest(input: ArrayBuffer | Uint8Array, fileName: string, opts: IngestOptions = {}): IngestResult {
  return ingestWith({}, input, fileName, opts);
}

/** The reader with plugins. Never throws. */
export function ingestWith(plugins: IngestPlugins, input: ArrayBuffer | Uint8Array, fileName: string, opts: IngestOptions = {}): IngestResult {
  const limits: Limits = { ...LIMITS, ...opts.limits };
  try {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (b.byteLength > limits.fileBytes) throw new UserDataError('TOO_BIG', String(limits.fileBytes), limits.fileBytes);
    const ext = extOf(fileName);
    const kind = sniff(b, ext);
    if (kind === 'zip' && !plugins.zip) throw new UserDataError('FORMAT_NOT_HERE', ext === 'kmz' ? 'kmz' : 'zip');
    const st = kind === 'zip' ? plugins.zip!(b, limits, { ...opts, crs: opts.crs ?? opts.forceCrs }, fromText) : fromText(dec(b), kind, { ...opts, crs: opts.crs ?? opts.forceCrs }, limits);
    return finish(st, fileName, opts, limits, plugins);
  } catch (e) { return failed(e); }
}

/** Features already read by the caller: the same checks, reprojection and layer as `ingest`. */
export function ingestFeaturesWith(plugins: IngestPlugins, raws: RawFeature[], fileName: string, format: Format, epsg: number | null, how: CrsInfo['how'], opts: IngestOptions = {}): IngestResult {
  try { return finish({ format, raws, epsg, how, extra: [] }, fileName, opts, { ...LIMITS, ...opts.limits }, plugins); } catch (e) { return failed(e); }
}

function finish(st0: Stage, fileName: string, opts: IngestOptions, limits: Limits, plugins: IngestPlugins): IngestResult {
  const p = { ...FREE, ...plugins };
  // A CRS the caller imposes wins over what the file says.
  const st: Stage = opts.forceCrs != null ? { ...st0, epsg: opts.forceCrs, how: 'chosen' } : st0;
  let epsg = st.epsg; let how = st.how;
  if (epsg === null) {
    // No CRS stated (a GeoJSON without `crs`, or a CSV): WGS 84 only when every coordinate fits lon / lat; else ask.
    if (looksLonLat(st.raws)) { epsg = 4326; how = st.format === 'geojson' ? 'format' : 'wgs84-by-range'; }
    else throw p.needed(looksStereo70(st.raws) ? 'stereo70' : undefined);
  }
  const tx = opts.resolveCrs ? opts.resolveCrs(epsg) : p.resolveCrs(epsg);
  if (!tx) throw p.refuse(epsg);
  const swap = opts.axisOrder === 'yx';
  const ctx: Ctx = { tx, epsg, swap, limits, tally: newTally() };
  const features = buildFeatures(st.raws, ctx);
  const t = ctx.tally;
  if (!features.length) {
    if (t.outOfRange) throw new UserDataError('CRS_OUT_OF_RANGE', `EPSG:${epsg}`);
    throw new UserDataError('GEOM_NULL', 'no usable geometry', t.read);
  }
  if (!plausible(features, epsg)) throw new UserDataError('CRS_AXES', `EPSG:${epsg}`);
  const issues: Issue[] = [...st.extra, ...statsIssues(t)];
  // Inside Romania a swapped pair is still a plausible place, so it cannot be detected: say it, and show where the layer is.
  if (st.xyFields && epsg !== 4326) issues.push({ code: 'CRS_AXES', level: 'info', detail: 'check' });
  issues.push(...p.notes(epsg));
  const layer: ParsedLayer = {
    name: baseName(st.name ?? fileName), format: st.format, crs: { epsg, how }, features, geometry: geometryKind(features), fields: describeFields(features),
    bbox: bboxOf(features), stats: { read: t.read, kept: features.length, dropped: t.read - features.length, repaired: t.repaired }, issues,
  };
  return { ok: true, layer };
}

function failed(e: unknown): IngestResult {
  if (e instanceof UserDataError) return { ok: false, issues: [{ code: e.code, level: 'error', detail: e.detail, n: e.n }] };
  if (e instanceof RangeError) return { ok: false, issues: [{ code: 'TOO_BIG', level: 'error', detail: 'memory' }] };
  return { ok: false, issues: [{ code: 'INTERNAL', level: 'error', detail: (e as Error)?.message?.slice(0, 100) }] };
}

export { epsgFromText };
