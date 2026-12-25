// Reading a project file someone gives us: every problem at once with its JSON path (so the person can fix the file in one
// pass), and a CLEAN project back: texts trimmed and cut to their limits, unknown keys dropped, a group that does not exist
// set to none, members of a group put next to each other. A file from a newer version is refused, not guessed.
import { CHART_TYPES, DATA_FORMATS, LIMITS, PROJECT_FORMAT, PROJECT_VERSION, PUBLISH_TEMPLATES, PAGE_ITEM_KINDS, PAGE_LAYOUT_FORMATS, defaultPage, defaultPublish, publishId, type DataFormat, type GeoCollection, type LayerData, type OdProject, type ProjectLayer, type ProjectPage, type ProjectPageItem, type ProjectPageLayout, type ProjectPublish, type ProjectStep, type ProjectTheme, type ProjectView, type ProjectViews, VIEWS_LAYOUTS, type ProjectChart } from '@orizont3d/core/project/model';
import { CERTAINTIES, LAYER_KINDS, TIERS, type LayerGroup, type LayerStyle, type Provenance } from '@orizont3d/core/layers/types';
import { propertyProblems, type PropertyValue } from '@orizont3d/core/layers/property';
import { fromGeoJSON } from '@orizont3d/core/annotations/geojson';
import type { Group as FilterGroup, FilterNode, Operator, Scalar } from '@orizont3d/core/attribute-filter';
import { normalizeGroups } from '@orizont3d/core/layers/order';
import { readWidgets } from '@orizont3d/core/project/widgets';
import { readSections } from '@orizont3d/core/project/sections';
import { readRasters, readRun } from '../analysis/validate';
import { readRasterData } from './raster-data';

export interface ProjectIssue { path: string; message: string; level: 'error' | 'warning' }
export type ProjectResult = { ok: true; project: OdProject; warnings: ProjectIssue[] } | { ok: false; issues: ProjectIssue[] };

const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const OPS: Operator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'in', 'contains', 'isNull', 'notNull'];
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isScalar = (v: unknown): v is Scalar => typeof v === 'string' || typeof v === 'boolean' || isNum(v);

/** Plain text: control characters out, spaces collapsed, cut to `max`. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function validateProject(input: unknown): ProjectResult {
  const issues: ProjectIssue[] = [];
  const err = (path: string, message: string) => issues.push({ path, message, level: 'error' });
  const warn = (path: string, message: string) => issues.push({ path, message, level: 'warning' });
  if (!isObj(input)) return { ok: false, issues: [{ path: '', message: 'the project must be a JSON object', level: 'error' }] };
  if (input.format !== PROJECT_FORMAT) err('format', `must be "${PROJECT_FORMAT}" (this is not a project file)`);
  if (!isNum(input.version) || !Number.isInteger(input.version)) err('version', `must be ${PROJECT_VERSION}`);
  else if (input.version > PROJECT_VERSION) err('version', `the file is version ${input.version}; this app reads up to ${PROJECT_VERSION}. Update the app to open it.`);
  else if (input.version < 1) err('version', `must be ${PROJECT_VERSION}`);
  if (issues.length) return { ok: false, issues };

  const title = cleanText(input.title, LIMITS.title);
  if (!title) err('title', 'the project needs a title');
  const place = typeof input.place === 'string' && SLUG.test(input.place) ? input.place : '';
  if (!place) err('place', 'a place id of the app (lowercase letters, digits, dashes)');
  let savedAt: string | null = null;
  if (input.savedAt !== null && input.savedAt !== undefined) {
    if (typeof input.savedAt === 'string' && !Number.isNaN(Date.parse(input.savedAt))) savedAt = input.savedAt; else warn('savedAt', 'not a date; left empty');
  }
  const view = readView(input.view, 'view', err);
  const theme = readTheme(input.theme, err, warn);

  // groups
  const groups: LayerGroup[] = [];
  if (input.groups !== undefined && !Array.isArray(input.groups)) err('groups', 'a list of groups');
  (Array.isArray(input.groups) ? input.groups : []).forEach((g, i) => {
    const at = `groups[${i}]`;
    if (!isObj(g) || typeof g.id !== 'string' || !ID.test(g.id)) { err(`${at}.id`, 'a group id (letters, digits, - _ . :)'); return; }
    if (groups.some((x) => x.id === g.id)) { err(`${at}.id`, `"${g.id}" is used twice`); return; }
    groups.push({ id: g.id, name: cleanText(g.name, LIMITS.name) || 'Group', collapsed: g.collapsed === true });
  });
  if (groups.length > LIMITS.groups) err('groups', `at most ${LIMITS.groups} groups`);

  // layers
  const layers: ProjectLayer[] = [];
  if (!Array.isArray(input.layers)) err('layers', 'a list of layers (it may be empty)');
  const rawLayers = Array.isArray(input.layers) ? input.layers : [];
  const seenIds = new Set<string>();
  if (rawLayers.length > LIMITS.layers) err('layers', `at most ${LIMITS.layers} layers`);
  rawLayers.slice(0, LIMITS.layers).forEach((l, i) => {
    const at = `layers[${i}]`;
    if (!isObj(l)) { err(at, 'a layer object'); return; }
    if (typeof l.id !== 'string' || !ID.test(l.id)) { err(`${at}.id`, 'a layer id (letters, digits, - _ . :)'); return; }
    if (seenIds.has(l.id)) { err(`${at}.id`, `"${l.id}" is used twice`); return; }
    seenIds.add(l.id);
    const name = cleanText(l.name, LIMITS.name);
    if (!name) err(`${at}.name`, 'the layer needs a name');
    if (!LAYER_KINDS.includes(l.kind as never)) err(`${at}.kind`, LAYER_KINDS.join(', '));
    const source = typeof l.source === 'string' && l.source.length <= 200 ? l.source : (err(`${at}.source`, 'the source id (module id, file:<name>, place:<place>/<layer>, annotations, run:<id>)'), '');
    let group: string | null = null;
    if (l.group !== null && l.group !== undefined) { if (typeof l.group === 'string' && groups.some((g) => g.id === l.group)) group = l.group; else warn(`${at}.group`, `"${String(l.group)}" is not in groups; the layer is put outside any group`); }
    const data = readData(l.data, `${at}.data`, err, warn);
    const provenance = readProvenance(l.provenance, `${at}.provenance`, warn);
    const style = readStyle(l.style, `${at}.style`, err);
    const filter = l.filter === null || l.filter === undefined ? null : readFilter(l.filter, `${at}.filter`, err, 0);
    const labels = isObj(l.labels) ? { field: typeof l.labels.field === 'string' && l.labels.field ? cleanText(l.labels.field, LIMITS.name) : null, size: isNum(l.labels.size) && l.labels.size >= 8 && l.labels.size <= 32 ? l.labels.size : 12 } : { field: null, size: 12 };
    const fields = isObj(l.popup) && Array.isArray(l.popup.fields) ? [...new Set(l.popup.fields.filter((f): f is string => typeof f === 'string' && f.length > 0 && f.length <= LIMITS.name))] : [];
    if (fields.length > LIMITS.popupFields) warn(`${at}.popup.fields`, `only the first ${LIMITS.popupFields} fields are kept`);
    const popup = { title: isObj(l.popup) && typeof l.popup.title === 'string' && l.popup.title ? cleanText(l.popup.title, LIMITS.name) : null, fields: fields.slice(0, LIMITS.popupFields) };
    if (!data || !style) return;
    const layer: ProjectLayer = { id: l.id, name: name || l.id, kind: l.kind as ProjectLayer['kind'], source, visible: l.visible !== false, group, style, filter, labels, popup, provenance, data };
    const note = cleanText(l.note, LIMITS.text); if (note) layer.note = note;
    if (l.sample === true) layer.sample = true;
    const run = readRun(l.analysis, `${at}.analysis`, warn); if (run) layer.analysis = run;
    if ((data.kind === 'inline' || data.kind === 'raster') && (!provenance.text || !provenance.licence)) warn(`${at}.provenance`, 'no source or license named; a published page will refuse this layer until one is');
    layers.push(layer);
  });

  // annotations: the annotation tool's own import, all or nothing
  let annotations: OdProject['annotations'] = [];
  if (input.annotations !== undefined && input.annotations !== null) {
    if (!Array.isArray(input.annotations)) err('annotations', 'a list of annotation features');
    else if (input.annotations.length) {
      const r = fromGeoJSON({ type: 'FeatureCollection', features: input.annotations });
      if (r.ok) annotations = r.features; else r.errors.slice(0, 5).forEach((e) => err('annotations', e));
    }
  }

  const steps = readSteps(input.steps, layers.map((l) => l.id), err, warn);
  const page = readPage(input.page, title, warn);
  const publish = readPublish(input.publish, title, warn);
  const views = readViews(input.views, err, warn);
  const charts = readCharts(input.charts, err, warn);
  const widgets = readWidgets(input.widgets, warn);
  const sections = readSections(input.sections, err);
  if (issues.some((x) => x.level === 'error')) return { ok: false, issues };
  const project: OdProject = { format: PROJECT_FORMAT, version: PROJECT_VERSION, title, place, savedAt, view, theme, layers: normalizeGroups(layers), groups, annotations, steps, page, publish, widgets };
  if (views) project.views = views;
  if (charts.length) project.charts = charts;
  if (input.sections !== undefined && input.sections !== null) project.sections = sections;
  return { ok: true, project, warnings: issues };
}

/** The synchronized views (COADA #18): a layout and 2 or 4 views. A wrong part is left out with a warning, never guessed. */
function readViews(v: unknown, err: (p: string, m: string) => void, warn: (p: string, m: string) => void): ProjectViews | null {
  if (v === undefined || v === null) return null;
  if (!isObj(v) || !Array.isArray(v.views)) { err('views', '{ layout, views: [...] }'); return null; }
  if (!VIEWS_LAYOUTS.includes(v.layout as never)) { err('views.layout', VIEWS_LAYOUTS.join(', ')); return null; }
  const want = v.layout === '2x2' ? 4 : 2;
  if (v.views.length !== want) { err('views.views', `${want} views for the ${String(v.layout)} layout`); return null; }
  const views = v.views.slice(0, LIMITS.views).map((x, i) => {
    const at = `views.views[${i}]`;
    const o = isObj(x) ? x : (err(at, '{ label, theme, year, layers, linked, camera }'), {} as Record<string, unknown>);
    const theme = o.theme === null || o.theme === undefined ? null : typeof o.theme === 'string' && SLUG.test(o.theme) ? o.theme : (warn(`${at}.theme`, 'not a theme id; the main map\'s theme is used'), null);
    const year = o.year === null || o.year === undefined ? null : isNum(o.year) && Number.isInteger(o.year) && o.year >= 1000 && o.year <= 2200 ? o.year : (warn(`${at}.year`, 'not a year; all years are shown'), null);
    const layers = o.layers === null || o.layers === undefined ? null : Array.isArray(o.layers) ? [...new Set(o.layers.filter((id): id is string => typeof id === 'string' && ID.test(id)))].slice(0, LIMITS.layers) : (warn(`${at}.layers`, 'not a list of layer ids; the main map\'s layers are used'), null);
    return { label: cleanText(o.label, 60), theme, year, layers, linked: o.linked !== false, camera: readView(o.camera, `${at}.camera`, err) };
  });
  return { layout: v.layout as ProjectViews['layout'], views };
}

function readView(v: unknown, at: string, err: (p: string, m: string) => void): ProjectView | null {
  if (v === null || v === undefined) return null;
  if (!isObj(v) || !Array.isArray(v.center) || v.center.length !== 2 || !v.center.every(isNum) || Math.abs(v.center[0] as number) > 180 || Math.abs(v.center[1] as number) > 90) { err(`${at}.center`, '[longitude, latitude] in degrees'); return null; }
  if (!isNum(v.zoom) || v.zoom < 0 || v.zoom > 24) { err(`${at}.zoom`, 'a number from 0 to 24'); return null; }
  return { center: [v.center[0] as number, v.center[1] as number], zoom: v.zoom, bearing: isNum(v.bearing) ? ((v.bearing % 360) + 360) % 360 : 0, pitch: isNum(v.pitch) ? Math.min(85, Math.max(0, v.pitch)) : 0 };
}

function readData(d: unknown, at: string, err: (p: string, m: string) => void, warn: (p: string, m: string) => void): LayerData | null {
  if (!isObj(d)) { err(at, '{ kind: "inline" | "omitted" | "place" | "module" | "none" | "raster", ... }'); return null; }
  if (d.kind === 'module' || d.kind === 'none') return { kind: d.kind };
  if (d.kind === 'raster') return readRasterData(d, at, err, warn);
  if (d.kind === 'place') {
    if (typeof d.place !== 'string' || !SLUG.test(d.place) || typeof d.layer !== 'string' || !/^[\w.-]{1,64}$/.test(d.layer)) { err(at, 'a place layer needs place and layer ids'); return null; }
    return { kind: 'place', place: d.place, layer: d.layer };
  }
  const format = DATA_FORMATS.includes(d.format as never) ? (d.format as DataFormat) : null;
  if (!format) { err(`${at}.format`, DATA_FORMATS.join(', ')); return null; }
  const fileName = typeof d.fileName === 'string' ? cleanText(d.fileName, LIMITS.name) : undefined;
  if (d.kind === 'omitted') return { kind: 'omitted', format, ...(fileName ? { fileName } : {}), count: isNum(d.count) && d.count >= 0 ? Math.floor(d.count) : 0 };
  if (d.kind !== 'inline') { err(`${at}.kind`, 'inline, omitted, place, module, none or raster'); return null; }
  const fc = d.features;
  if (!isObj(fc) || fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) { err(`${at}.features`, 'a GeoJSON FeatureCollection'); return null; }
  if (fc.features.length > LIMITS.featuresPerLayer) { err(`${at}.features`, `at most ${LIMITS.featuresPerLayer.toLocaleString('en-US')} features per layer`); return null; }
  for (let i = 0; i < fc.features.length; i++) {
    const f = fc.features[i];
    if (!isObj(f) || f.type !== 'Feature' || (f.geometry !== null && (!isObj(f.geometry) || typeof f.geometry.type !== 'string')) || (f.properties !== null && f.properties !== undefined && !isObj(f.properties))) { err(`${at}.features.features[${i}]`, 'a GeoJSON Feature (type, geometry, properties)'); return null; }
  }
  const rasters = readRasters(d.rasters, `${at}.rasters`, warn);
  return { kind: 'inline', format, ...(fileName ? { fileName } : {}), features: fc as unknown as GeoCollection, ...(rasters ? { rasters } : {}) };
}

function readProvenance(p: unknown, at: string, warn: (p: string, m: string) => void): Provenance {
  if (!isObj(p)) return { text: null, licence: null, tier: null, year: null, certainty: null };
  const text = cleanText(p.text, LIMITS.text) || null;
  const licence = cleanText(p.licence, LIMITS.name) || null;
  const tier = TIERS.includes(p.tier as never) ? (p.tier as Provenance['tier']) : null;
  if (p.tier !== undefined && p.tier !== null && !tier) warn(`${at}.tier`, 'A, B, C or D; left empty');
  const year = isNum(p.year) && Number.isInteger(p.year) && p.year >= 1000 && p.year <= 2100 ? p.year : null;
  const certainty = CERTAINTIES.includes(p.certainty as never) ? (p.certainty as Provenance['certainty']) : null;
  const out: Provenance = { text, licence, tier, year, certainty };
  if (typeof p.url === 'string') { try { if (['https:', 'http:'].includes(new URL(p.url).protocol)) out.url = p.url; } catch { warn(`${at}.url`, 'not a web address; left out'); } }
  return out;
}

function readStyle(s: unknown, at: string, err: (p: string, m: string) => void): LayerStyle | null {
  if (!isObj(s)) { err(at, '{ color, opacity, width, radius, outline }: each fixed, by zoom or by data'); return null; }
  const probs = [...propertyProblems(s.color, `${at}.color`, 'color'), ...(['opacity', 'width', 'radius'] as const).flatMap((k) => propertyProblems(s[k], `${at}.${k}`, 'number'))];
  if (typeof s.outline !== 'string' || !HEX.test(s.outline)) probs.push(`${at}.outline: a #rrggbb color`);
  probs.forEach((p) => { const k = p.indexOf(': '); err(p.slice(0, k), p.slice(k + 2)); });
  if (probs.length) return null;
  const op = s.opacity as PropertyValue<number>;
  if (op.mode === 'fixed' && (op.value < 0 || op.value > 1)) { err(`${at}.opacity.value`, 'from 0 to 1'); return null; }
  return { color: s.color as PropertyValue<string>, opacity: op, width: s.width as PropertyValue<number>, radius: s.radius as PropertyValue<number>, outline: s.outline as string };
}

function readTheme(t: unknown, err: (p: string, m: string) => void, warn: (p: string, m: string) => void): ProjectTheme {
  if (t === null || t === undefined) return { id: null, overrides: {} };
  if (!isObj(t)) { err('theme', '{ id, overrides }'); return { id: null, overrides: {} }; }
  const id = t.id === null || t.id === undefined ? null : typeof t.id === 'string' && SLUG.test(t.id) ? t.id : (warn('theme.id', 'not a theme id; the default is used'), null);
  const overrides: Record<string, PropertyValue> = {};
  if (t.overrides !== undefined && !isObj(t.overrides)) err('theme.overrides', 'an object of "<style layer>.<property>" -> property');
  const entries = isObj(t.overrides) ? Object.entries(t.overrides) : [];
  if (entries.length > LIMITS.overrides) err('theme.overrides', `at most ${LIMITS.overrides}`);
  for (const [k, v] of entries.slice(0, LIMITS.overrides)) {
    if (!/^[\w.:-]{1,128}$/.test(k)) { err(`theme.overrides.${k}`, 'a "<style layer>.<property>" key'); continue; }
    const asColor = propertyProblems(v, `theme.overrides.${k}`, 'color');
    const asNumber = propertyProblems(v, `theme.overrides.${k}`, 'number');
    if (asColor.length && asNumber.length) { err(`theme.overrides.${k}`, 'a property: fixed, by zoom or by data, with colors or numbers'); continue; }
    overrides[k] = v as PropertyValue;
  }
  return { id, overrides };
}

function readSteps(s: unknown, layerIds: string[], err: (p: string, m: string) => void, warn: (p: string, m: string) => void): ProjectStep[] {
  if (s === undefined || s === null) return [];
  if (!Array.isArray(s)) { err('steps', 'a list of steps'); return []; }
  if (s.length > LIMITS.steps) err('steps', `at most ${LIMITS.steps} steps`);
  return s.slice(0, LIMITS.steps).flatMap((x, i) => {
    if (!isObj(x)) { err(`steps[${i}]`, '{ title, text, view, layers }'); return []; }
    const layers = Array.isArray(x.layers) ? x.layers.filter((id): id is string => typeof id === 'string') : [];
    const unknown = layers.filter((id) => !layerIds.includes(id));
    if (unknown.length) warn(`steps[${i}].layers`, `not in the project: ${unknown.join(', ')}; left out`);
    const step: ProjectStep = { title: cleanText(x.title, LIMITS.title), text: cleanText(x.text, 2000), view: readView(x.view, `steps[${i}].view`, err), layers: layers.filter((id) => layerIds.includes(id)) };
    // The optional parts of a "My story" step: kept when well formed, left out with a warning otherwise.
    if (x.time !== undefined) { if (typeof x.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)) step.time = x.time; else warn(`steps[${i}].time`, 'not a time HH:MM; left out'); }
    if (x.chart !== undefined) { if (typeof x.chart === 'string' && x.chart.length > 0 && x.chart.length <= 80) step.chart = x.chart; else warn(`steps[${i}].chart`, 'not a series id; left out'); }
    if (x.seconds !== undefined) { if (isNum(x.seconds) && x.seconds >= 1 && x.seconds <= 120) step.seconds = x.seconds; else warn(`steps[${i}].seconds`, 'not 1 to 120 seconds; left out'); }
    return [step];
  });
}

function readFilter(f: unknown, at: string, err: (p: string, m: string) => void, depth: number): FilterGroup | null {
  if (!isObj(f) || (f.combinator !== 'and' && f.combinator !== 'or') || !Array.isArray(f.items)) { err(at, '{ combinator: "and" | "or", items: [...] }'); return null; }
  if (depth >= LIMITS.filterDepth) { err(at, `at most ${LIMITS.filterDepth} levels of groups`); return null; }
  const items: FilterNode[] = [];
  f.items.forEach((x, i) => {
    const p = `${at}.items[${i}]`;
    if (isObj(x) && Array.isArray(x.items)) { const g = readFilter(x, p, err, depth + 1); if (g) items.push(g); return; }
    if (!isObj(x) || typeof x.field !== 'string' || !OPS.includes(x.op as Operator)) { err(p, '{ field, op, value }'); return; }
    const c: FilterNode = { field: x.field, op: x.op as Operator };
    if (isScalar(x.value)) c.value = x.value;
    if (isScalar(x.value2)) c.value2 = x.value2;
    if (Array.isArray(x.values)) c.values = x.values.filter(isScalar);
    items.push(c);
  });
  return { combinator: f.combinator, items };
}

function readPage(p: unknown, title: string, warn: (p: string, m: string) => void): ProjectPage {
  const d = defaultPage(title);
  if (!isObj(p)) return d;
  const b = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const page: ProjectPage = { title: cleanText(p.title, LIMITS.title) || d.title, subtitle: cleanText(p.subtitle, LIMITS.title), size: p.size === 'A3' ? 'A3' : 'A4', orientation: p.orientation === 'portrait' ? 'portrait' : 'landscape', legend: b(p.legend, true), scale: b(p.scale, true), north: b(p.north, true), sources: true };
  const layout = p.layout === undefined ? undefined : readPageLayout(p.layout, warn);
  if (layout) page.layout = layout;
  const units = p.units === undefined ? undefined : readUnits(p.units, warn);
  if (units) page.units = units;
  return page;
}

const isShare = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1;

function readPageLayout(v: unknown, warn: (p: string, m: string) => void): ProjectPageLayout | undefined {
  const at = 'page.layout';
  if (!isObj(v)) { warn(at, 'not an object; the page is made from its size and switches'); return undefined; }
  let format = v.format as ProjectPageLayout['format'];
  if (!PAGE_LAYOUT_FORMATS.includes(format)) { warn(`${at}.format`, `not one of ${PAGE_LAYOUT_FORMATS.join(', ')}; A4 is used`); format = 'A4'; }
  const items: ProjectPageItem[] = [];
  (Array.isArray(v.items) ? v.items : []).forEach((x: unknown, i: number) => {
    const k = isObj(x) ? (x.kind as ProjectPageItem['kind']) : undefined;
    if (!isObj(x) || !k || !PAGE_ITEM_KINDS.includes(k) || items.some((o) => o.kind === k) || ![x.x, x.y, x.w, x.h].every(isShare)) { warn(`${at}.items[${i}]`, 'not a page item (a known kind, once, with a box inside the sheet); left out'); return; }
    const it: ProjectPageItem = { kind: k, x: x.x as number, y: x.y as number, w: x.w as number, h: x.h as number, visible: typeof x.visible === 'boolean' ? x.visible : true };
    if (k === 'north') it.north = x.north === 'always' ? 'always' : 'auto';
    items.push(it);
  });
  const out: ProjectPageLayout = { format, orientation: format === '4:5' ? 'portrait' : format === '16:9' ? 'landscape' : v.orientation === 'portrait' ? 'portrait' : 'landscape', items };
  const alt = cleanText(v.mapAlt, 500);
  if (alt) out.mapAlt = alt;
  return out;
}

/** The legend's units: text by layer id; anything else is left out with one warning. */
function readUnits(v: unknown, warn: (p: string, m: string) => void): Record<string, string> | undefined {
  if (!isObj(v)) { warn('page.units', 'not an object; no units'); return undefined; }
  const out: Record<string, string> = {};
  let dropped = 0;
  for (const [k, u] of Object.entries(v).slice(0, 200)) { const t = cleanText(u, 40); if (ID.test(k) && typeof u === 'string' && t) out[k] = t; else dropped++; }
  if (dropped) warn('page.units', `${dropped} unit${dropped === 1 ? '' : 's'} not a text for a layer id; left out`);
  return Object.keys(out).length ? out : undefined;
}

function readPublish(p: unknown, title: string, warn: (p: string, m: string) => void): ProjectPublish {
  const d = defaultPublish(title);
  if (!isObj(p)) return d;
  // a page folder name that is not one is a setting to fix, not a reason to refuse the whole file
  const id = publishId(p.id, title);
  if (p.id !== undefined && id !== p.id) warn('publish.id', `not a page folder name (lowercase letters, digits and dashes); "${id}" is used`);
  const langs = Array.isArray(p.languages) ? [...new Set(p.languages.filter((l): l is 'ro' | 'en' => l === 'ro' || l === 'en'))] : d.languages;
  return { id, template: PUBLISH_TEMPLATES.includes(p.template as never) ? (p.template as ProjectPublish['template']) : d.template, languages: langs.length ? langs : d.languages, use: p.use === 'commercial' ? 'commercial' : 'noncommercial', description: cleanText(p.description, LIMITS.text) };
}

/** The charts made from tables (COADA #15): a chart whose table or columns do not hold together is an error with its path;
 *  a chart without source or license is kept (the tool asks for them again before any export) with a warning. */
function readCharts(c: unknown, err: (p: string, m: string) => void, warn: (p: string, m: string) => void): ProjectChart[] {
  if (c === undefined || c === null) return [];
  if (!Array.isArray(c)) { err('charts', 'a list of charts'); return []; }
  if (c.length > LIMITS.charts) err('charts', `at most ${LIMITS.charts} charts`);
  const seen = new Set<string>();
  return c.slice(0, LIMITS.charts).flatMap((x, i) => {
    const at = `charts[${i}]`;
    if (!isObj(x) || typeof x.id !== 'string' || !ID.test(x.id)) { err(`${at}.id`, 'a chart id (letters, digits, - _ . :)'); return []; }
    if (seen.has(x.id)) { err(`${at}.id`, `"${x.id}" is used twice`); return []; }
    seen.add(x.id);
    if (!CHART_TYPES.includes(x.type as never)) { err(`${at}.type`, CHART_TYPES.join(', ')); return []; }
    const t = x.table;
    if (!isObj(t) || !Array.isArray(t.header) || !Array.isArray(t.rows)) { err(`${at}.table`, '{ header: [...], rows: [[...]] }'); return []; }
    if (t.header.length < 2 || t.header.length > LIMITS.chartColumns || !t.header.every((h) => typeof h === 'string')) { err(`${at}.table.header`, `2 to ${LIMITS.chartColumns} column names`); return []; }
    if (t.rows.length > LIMITS.chartRows) { err(`${at}.table.rows`, `at most ${LIMITS.chartRows} rows`); return []; }
    const width = t.header.length;
    const badRow = t.rows.findIndex((r) => !Array.isArray(r) || r.length !== width || !r.every((v) => typeof v === 'string' && v.length <= LIMITS.chartCell));
    if (badRow >= 0) { err(`${at}.table.rows[${badRow}]`, `${width} text cells of at most ${LIMITS.chartCell} characters`); return []; }
    const header = (t.header as string[]).map((h) => cleanText(h, LIMITS.name));
    if (typeof x.x !== 'string' || !header.includes(x.x)) { err(`${at}.x`, 'a column of the table'); return []; }
    const y = Array.isArray(x.y) ? x.y.filter((v): v is string => typeof v === 'string') : [];
    if (!y.length || y.some((v) => !header.includes(v))) { err(`${at}.y`, 'one or more columns of the table'); return []; }
    const source = cleanText(x.source, LIMITS.text), license = cleanText(x.license, LIMITS.name);
    if (!source || !license) warn(at, 'no source or license; the chart cannot be exported until both are written');
    const kinds = isObj(x.kinds) ? Object.fromEntries(Object.entries(x.kinds).filter(([k, v]) => header.includes(k) && (v === 'number' || v === 'date' || v === 'category'))) as ProjectChart['kinds'] : undefined;
    return [{ id: x.id, title: cleanText(x.title, LIMITS.title), note: cleanText(x.note, LIMITS.text), type: x.type as ProjectChart['type'], x: x.x, y, decimal: x.decimal === 'dot' || x.decimal === 'comma' ? x.decimal : null, theme: x.theme === 'dark' ? 'dark' : 'light', table: { header, rows: t.rows as string[][] }, source, license, ...(kinds && Object.keys(kinds).length ? { kinds } : {}) }];
  });
}
