// Annotations (adopt/adnotari): the user's own sketch layer. Pure core, no React and no MapLibre.
// Every annotation is a valid GeoJSON Feature (RFC 7946: [longitude, latitude] order) with a small property set.

export type Position = [number, number];
export type AnnotationGeometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'Polygon'; coordinates: Position[][] };
export type Kind = 'marker' | 'text' | 'line' | 'area';
export type ColorKey = 'orange' | 'blue' | 'green' | 'purple' | 'crimson' | 'teal';
export type Width = 'thin' | 'normal' | 'thick';

export interface AnnotationProps {
  id: string;
  kind: Kind;
  color: ColorKey;
  width: Width;
  /** Short title (the label of a text annotation). Plain text. */
  label: string;
  /** Longer note. Plain text. */
  note: string;
}
export interface Annotation { type: 'Feature'; id: string; geometry: AnnotationGeometry; properties: AnnotationProps }
export interface AnnotationCollection { type: 'FeatureCollection'; features: Annotation[] }

export const LIMITS = {
  features: 500,
  verticesPerFeature: 1000,
  verticesTotal: 20000,
  label: 80,
  note: 500,
  importBytes: 2_000_000,
  history: 100,
} as const;

/**
 * Six colors, each at least 3:1 (WCAG 1.4.11, graphical objects) against both reference basemaps below.
 * The map also draws a halo, but the color itself holds on its own.
 */
export const PALETTE: Record<ColorKey, string> = {
  orange: '#d9480f', blue: '#1c7ed6', green: '#2b8a3e', purple: '#ae3ec9', crimson: '#c2255c', teal: '#0c8599',
};
export const COLOR_KEYS = Object.keys(PALETTE) as ColorKey[];
export const DEFAULT_COLOR: ColorKey = 'orange';
export const WIDTH_PX: Record<Width, number> = { thin: 2, normal: 3, thick: 5 };
export const WIDTHS: Width[] = ['thin', 'normal', 'thick'];
export const KINDS: Kind[] = ['marker', 'text', 'line', 'area'];
/** The lightest and the darkest basemap backgrounds the app ships; contrast is checked against both. */
export const BASEMAP_LIGHT = '#e8e6e0';
export const BASEMAP_DARK = '#14181d';
/** Halo around labels: dark text on a light halo, 4.5:1 or better (WCAG 1.4.3). */
export const LABEL_TEXT = '#10151a';
export const LABEL_HALO = '#ffffff';

export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TAG_START = /<\/?[a-zA-Z!?]/, STARTS_WITH_TAG = /^<\/?[a-zA-Z!?]/;

/** The text without its tag-like sequences: from a `<` that starts a tag to the next `>`, or to the end. One pass. */
function withoutTags(s: string): string {
  let out = '', from = 0;
  for (let lt = s.indexOf('<'); lt >= 0; lt = s.indexOf('<', from)) {
    const tag = STARTS_WITH_TAG.test(s.slice(lt, lt + 3));
    out += s.slice(from, tag ? lt : lt + 1);
    if (!tag) { from = lt + 1; continue; }
    const gt = s.indexOf('>', lt);
    if (gt < 0) return out;
    from = gt + 1;
  }
  return out + s.slice(from);
}

/** Plain text only: tag-like sequences and control / invisible characters are removed, the rest kept as typed. */
export function cleanText(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  // The invisible characters go first: one between `<` and a tag's name would hide the tag until it is removed.
  // eslint-disable-next-line no-control-regex
  let t = withoutTags(s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g, ''));
  // Tags nested in each other (`<<b>b>`) leave a tag after one pass: then no `<` is kept at all (linear, unlike passes
  // repeated until nothing changes).
  if (TAG_START.test(t)) t = t.replaceAll('<', '');
  t = t.trim();
  return Array.from(t).slice(0, max).join('');
}

/** For any sink that takes HTML (the map renders text through a text field, so it normally never needs this). */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export const isLng = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= -180 && n <= 180;
export const isLat = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= -90 && n <= 90;

export function vertexCount(g: AnnotationGeometry): number {
  return g.type === 'Point' ? 1 : g.type === 'LineString' ? g.coordinates.length : g.coordinates.reduce((n, r) => n + r.length, 0);
}
export function totalVertices(list: Annotation[]): number {
  return list.reduce((n, a) => n + vertexCount(a.geometry), 0);
}

/** [west, south, east, north] of the annotation. */
export function bounds(a: Annotation): [number, number, number, number] {
  const pts: Position[] = a.geometry.type === 'Point' ? [a.geometry.coordinates] : a.geometry.type === 'LineString' ? a.geometry.coordinates : a.geometry.coordinates.flat();
  const lngs = pts.map((p) => p[0]); const lats = pts.map((p) => p[1]);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

/** Validates one geometry for its kind. Returns an error message or null. */
export function geometryError(kind: Kind, g: unknown): string | null {
  if (!g || typeof g !== 'object') return 'geometry missing';
  const geo = g as { type?: unknown; coordinates?: unknown };
  const pos = (p: unknown): string | null => {
    if (!Array.isArray(p) || p.length < 2 || p.length > 3) return 'a position needs [lng, lat]';
    if (!isLng(p[0])) return `longitude out of range: ${String(p[0])}`;
    if (!isLat(p[1])) return `latitude out of range: ${String(p[1])}`;
    if (p.length === 3 && !(typeof p[2] === 'number' && Number.isFinite(p[2]))) return 'altitude is not a number';
    return null;
  };
  const wantType = kind === 'marker' || kind === 'text' ? 'Point' : kind === 'line' ? 'LineString' : 'Polygon';
  if (geo.type !== wantType) return `${kind} needs a ${wantType}, got ${String(geo.type)}`;
  const c = geo.coordinates;
  if (wantType === 'Point') return pos(c);
  if (!Array.isArray(c)) return 'coordinates missing';
  if (wantType === 'LineString') {
    if (c.length < 2) return 'a line needs at least 2 points';
    if (c.length > LIMITS.verticesPerFeature) return `more than ${LIMITS.verticesPerFeature} points`;
    for (const p of c) { const e = pos(p); if (e) return e; }
    return null;
  }
  if (c.length < 1) return 'a polygon needs a ring';
  let n = 0;
  for (const ring of c) {
    if (!Array.isArray(ring) || ring.length < 4) return 'a ring needs at least 4 positions (closed)';
    n += ring.length;
    if (n > LIMITS.verticesPerFeature) return `more than ${LIMITS.verticesPerFeature} points`;
    for (const p of ring) { const e = pos(p); if (e) return e; }
    const a = ring[0] as number[]; const b = ring[ring.length - 1] as number[];
    if (a[0] !== b[0] || a[1] !== b[1]) return 'a ring must close (first position equals last)';
    if (new Set(ring.map((p: number[]) => `${p[0]},${p[1]}`)).size < 3) return 'a ring needs 3 distinct points';
  }
  return null;
}

let counter = 0;
/** A short unique id. Injectable in the store for tests. */
export function newId(): string {
  counter += 1;
  return `a${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function roundPosition(p: number[]): Position { return [+p[0].toFixed(7), +p[1].toFixed(7)]; }
export function normalizeGeometry(g: AnnotationGeometry): AnnotationGeometry {
  if (g.type === 'Point') return { type: 'Point', coordinates: roundPosition(g.coordinates) };
  if (g.type === 'LineString') return { type: 'LineString', coordinates: g.coordinates.map(roundPosition) };
  return { type: 'Polygon', coordinates: g.coordinates.map((r) => r.map(roundPosition)) };
}

export function makeAnnotation(kind: Kind, geometry: AnnotationGeometry, p: Partial<Omit<AnnotationProps, 'id' | 'kind'>> = {}, id: string = newId()): Annotation {
  return {
    type: 'Feature', id, geometry: normalizeGeometry(geometry),
    properties: {
      id, kind,
      color: p.color && p.color in PALETTE ? p.color : DEFAULT_COLOR,
      width: p.width && WIDTHS.includes(p.width) ? p.width : 'normal',
      label: cleanText(p.label, LIMITS.label), note: cleanText(p.note, LIMITS.note),
    },
  };
}
