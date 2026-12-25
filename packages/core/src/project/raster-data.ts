// Reading the `raster` data of a project layer (the person's own GeoTIFF / COG, batch 2a): the reference and the metadata are
// checked one by one (null over wrong: a field that does not read is an error, never a guess), the bytes only up to the inline
// limit (a larger file is a reference: the project asks for the file again), the preview as a raster picture. Pure.
import { readRasters } from '../analysis/validate';
import { RASTER_INLINE_BYTES, type LayerData, type RasterRefData } from '@orizont3d/core/project/model';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown, min = 0): v is number => isNum(v) && Number.isInteger(v) && v >= min;
const text = (v: unknown, max: number) => (typeof v === 'string' ? Array.from(v, (c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('').trim().slice(0, max) : '');
const KINDS = ['elevation', 'continuous', 'classes'] as const;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function readRasterData(d: Record<string, unknown>, at: string, err: (p: string, m: string) => void, warn: (p: string, m: string) => void): Extract<LayerData, { kind: 'raster' }> | null {
  if (d.format !== 'geotiff') { err(`${at}.format`, 'geotiff'); return null; }
  const r = d.raster;
  if (!isObj(r)) { err(`${at}.raster`, 'the raster reference: id, sha256, size, CRS, band and what the values are'); return null; }
  const bad: string[] = [];
  if (typeof r.id !== 'string' || !/^[0-9a-f]{32}$/.test(r.id)) bad.push('id (32 hex characters)');
  if (typeof r.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(r.sha256) || (typeof r.id === 'string' && !r.sha256.startsWith(r.id))) bad.push('sha256 (64 hex characters, starting with the id)');
  if (!isInt(r.bytes, 1)) bad.push('bytes');
  if (!isInt(r.width, 1) || !isInt(r.height, 1)) bad.push('width / height');
  if (!isInt(r.bands, 1) || !isInt(r.band, 1) || (isNum(r.band) && isNum(r.bands) && r.band > r.bands)) bad.push('band / bands');
  if (!isInt(r.epsg, 1)) bad.push('epsg');
  if (!isNum(r.cellM) || r.cellM <= 0) bad.push('cellM');
  const bb = r.bbox;
  if (!Array.isArray(bb) || bb.length !== 4 || !bb.every(isNum) || !(bb[0] < bb[2] && bb[1] < bb[3]) || Math.abs(bb[0]) > 180 || Math.abs(bb[2]) > 180 || Math.abs(bb[1]) > 90 || Math.abs(bb[3]) > 90) bad.push('bbox (west, south, east, north in degrees)');
  if (!KINDS.includes(r.kind as never)) bad.push(`kind (${KINDS.join(', ')})`);
  if (bad.length) { err(`${at}.raster`, `not readable: ${bad.join('; ')}`); return null; }
  const source = text(r.source, 300), license = text(r.license, 300);
  if (!source || !license) warn(`${at}.raster`, 'the raster names no source or license; a published page will refuse it until one is');
  const level = ['A', 'B', 'C', 'D'].includes(r.level as string) ? (r.level as RasterRefData['level']) : null;
  const nodata = r.nodata === null || isNum(r.nodata) || (typeof r.nodata === 'string' && r.nodata.length <= 24) ? (r.nodata as number | string | null) : null;
  const st = isObj(r.stats) ? r.stats : {};
  const num = (v: unknown) => (isNum(v) ? v : null);
  const raster: RasterRefData = {
    id: r.id as string, sha256: r.sha256 as string, bytes: r.bytes as number, name: text(r.name, 120) || 'raster.tif', cog: r.cog === true,
    width: r.width as number, height: r.height as number, bands: r.bands as number, band: r.band as number, bandType: text(r.bandType, 24) || 'unknown',
    nodata, epsg: r.epsg as number, crsName: text(r.crsName, 120) || null, cellM: r.cellM as number, bbox: bb as [number, number, number, number],
    kind: r.kind as RasterRefData['kind'], unit: text(r.unit, 24) || null, source, license, level, year: isInt(r.year, 1800) && r.year <= 2100 ? r.year : null,
    stats: { min: num(st.min), max: num(st.max), mean: num(st.mean), valid_share: num(st.valid_share), approximate: st.approximate === true },
  };
  const out: Extract<LayerData, { kind: 'raster' }> = { kind: 'raster', format: 'geotiff', fileName: text(d.fileName, 120) || raster.name, raster };
  if (d.inline !== undefined) {
    const max = Math.ceil(RASTER_INLINE_BYTES / 3) * 4;
    if (typeof d.inline !== 'string' || !BASE64.test(d.inline)) err(`${at}.inline`, 'the file as base64');
    else if (d.inline.length > max) err(`${at}.inline`, `the file is larger than ${RASTER_INLINE_BYTES / 1048576} MB: keep the reference only (the project asks for the file again)`);
    else out.inline = d.inline;
  }
  if (d.preview !== undefined) {
    const p = readRasters([d.preview], `${at}.preview`, warn);
    if (p?.length) out.preview = p[0];
  }
  return out;
}
