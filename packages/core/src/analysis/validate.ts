// A bad run is dropped with a warning (the layer still opens, without its trace); a bad raster is dropped with a
// warning (the vectors still open). Nothing is guessed back.
import { asTier } from './provenance';
import type { AnalysisRun, RasterOverlay, RunInput } from '@orizont3d/core/analysis/types';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const json = (v: unknown) => { try { return JSON.stringify(v).length; } catch { return Infinity; } };

export const RUN_LIMITS = { params: 60, paramBytes: 20_000, inputs: 12, rasters: 8, rasterBytes: 15_000_000 } as const;

export function readRun(v: unknown, at: string, warn: (p: string, m: string) => void): AnalysisRun | null {
  if (v === undefined || v === null) return null;
  const bad = (m: string) => { warn(at, `${m}; the trace of the run is left out (the layer opens without it)`); return null; };
  if (!isObj(v)) return bad('not an object');
  const def = str(v.def, 64);
  if (!def || !/^[a-z0-9][a-z0-9-_]{0,63}$/.test(def)) return bad('def: a tool id');
  if (v.ranOn !== 'browser' && v.ranOn !== 'server') return bad('ranOn: browser or server');
  if (typeof v.at !== 'string' || Number.isNaN(Date.parse(v.at))) return bad('at: a date');
  if (!isObj(v.params) || Object.keys(v.params).length > RUN_LIMITS.params || json(v.params) > RUN_LIMITS.paramBytes) return bad('params: an object of the values');
  if (!isObj(v.inputs) || Object.keys(v.inputs).length > RUN_LIMITS.inputs) return bad('inputs: an object');
  const inputs: Record<string, RunInput> = {};
  for (const [k, i] of Object.entries(v.inputs)) {
    if (!isObj(i)) return bad(`inputs.${k}: an object`);
    const r: RunInput = {};
    for (const f of ['layerId', 'name', 'ref', 'dataVersion'] as const) { const s = str(i[f], 200); if (s) r[f] = s; }
    if ('tier' in i) r.tier = asTier(i.tier);
    if (typeof i.source === 'string') r.source = i.source.slice(0, 300); else if (i.source === null) r.source = null;
    if (isObj(i.geometry) && i.geometry.type === 'Point' && Array.isArray(i.geometry.coordinates) && i.geometry.coordinates.length === 2 && i.geometry.coordinates.every(isNum)) r.geometry = { type: 'Point', coordinates: i.geometry.coordinates as [number, number] };
    inputs[k] = r;
  }
  const precision = isObj(v.precision) && typeof v.precision.en === 'string' ? { en: v.precision.en.slice(0, 300), ...(typeof v.precision.ro === 'string' ? { ro: v.precision.ro.slice(0, 300) } : {}) } : null;
  return {
    def, defVersion: isNum(v.defVersion) ? Math.floor(v.defVersion) : 1, label: str(v.label, 120) ?? def, params: v.params, inputs, ranOn: v.ranOn, at: v.at, precision,
    ...(str(v.engine, 120) ? { engine: str(v.engine, 120) } : {}), ...(str(v.place, 64) ? { place: str(v.place, 64) } : {}),
  };
}

const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

export function readRasters(v: unknown, at: string, warn: (p: string, m: string) => void): RasterOverlay[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) { warn(at, 'not a list; the rasters are left out'); return undefined; }
  const out: RasterOverlay[] = [];
  let bytes = 0;
  v.slice(0, RUN_LIMITS.rasters).forEach((r, i) => {
    const p = `${at}[${i}]`;
    if (!isObj(r)) { warn(p, 'not an object; left out'); return; }
    const corners = Array.isArray(r.coordinates) && r.coordinates.length === 4 && r.coordinates.every((c) => Array.isArray(c) && c.length === 2 && c.every(isNum) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90);
    const lg = r.legend;
    const legendOk = isObj(lg) && ((lg.kind === 'continuous' && isNum(lg.min) && isNum(lg.max) && Array.isArray(lg.stops)) || (lg.kind === 'classes' && Array.isArray(lg.items)));
    if (typeof r.dataUrl !== 'string' || !PNG.test(r.dataUrl)) { warn(`${p}.dataUrl`, 'a PNG data URL; left out'); return; }
    if (!corners) { warn(`${p}.coordinates`, 'four [lon, lat] corners; left out'); return; }
    if (!legendOk) { warn(`${p}.legend`, 'a legend with its numbers (continuous or classes); left out'); return; }
    if (!isNum(r.width) || !isNum(r.height)) { warn(p, 'width and height; left out'); return; }
    bytes += r.dataUrl.length;
    if (bytes > RUN_LIMITS.rasterBytes) { warn(p, `the pictures of a layer are limited to ${RUN_LIMITS.rasterBytes / 1e6} MB; left out`); return; }
    const stats: Record<string, number | null> = {};
    if (isObj(r.stats)) for (const [k, x] of Object.entries(r.stats)) stats[k.slice(0, 64)] = isNum(x) ? x : null;
    out.push({
      id: str(r.id, 64) ?? `r${i + 1}`, name: str(r.name, 120) ?? `raster ${i + 1}`, dataUrl: r.dataUrl, coordinates: r.coordinates as [number, number][], width: r.width, height: r.height,
      legend: lg as unknown as RasterOverlay['legend'], unit: typeof r.unit === 'string' ? r.unit.slice(0, 32) : null, stats, geotiff: typeof r.geotiff === 'string' ? r.geotiff.slice(0, 500) : null,
    });
  });
  if (v.length > RUN_LIMITS.rasters) warn(at, `only the first ${RUN_LIMITS.rasters} rasters are kept`);
  return out.length ? out : undefined;
}
