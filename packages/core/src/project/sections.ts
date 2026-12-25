// COADA #35 (sectiuni-clip): a section drawn on the map, as the project file keeps it. A `line` is a vertical section
// (the cutting plane stands on the line, the block is kept on its left side looking from the first point to the second,
// `width` metres deep); a `box` is a cut-away: the polygon's block of ground and buildings, walls all round. Pure: the
// checks here are the ones the panel, the project reader and the layer share, so a cut that is drawn is a cut that saves.
import { toMetres, type LngLat } from '../geo-metres';

export type SectionKind = 'line' | 'box';
export const SECTION_KINDS: readonly SectionKind[] = ['line', 'box'];

export interface SectionCut {
  /** Unique in the project (letters, digits, - _ . :). */
  id: string;
  kind: SectionKind;
  /** WGS84 [lng, lat]: a line has exactly 2, a box 3 or more (the ring closes by itself, no repeated first point). */
  points: LngLat[];
  /** A line's block depth on its kept side (metres). Ignored by a box. */
  width: number;
  /** How far the block's floor goes below its lowest ground (metres): a frame, not a depth of anything. */
  floor: number;
  /** Vertical exaggeration of the ground (the buildings keep their own heights), said on the map. */
  exag: number;
  /** How high the block is lifted out of the map (metres): 0 in place. */
  lift: number;
  /** The person's own name for it (shown in the list and on the profile). */
  label: string;
}

export const SECTION_LIMITS = {
  sections: 20, points: 64, label: 80,
  width: [20, 2000], floor: [0, 500], exag: [1, 10], lift: [0, 500],
  /** The shortest line and the smallest box that make a readable cut (metres, square metres). */
  minLength: 5, minArea: 25,
} as const;

export const defaultCut = (id: string, kind: SectionKind, points: LngLat[]): SectionCut => ({
  id, kind, points, width: 300, floor: 30, exag: kind === 'line' ? 2 : 1, lift: kind === 'box' ? 60 : 0, label: '',
});

const segX = (a: [number, number], b: [number, number], c: [number, number], d: [number, number]): boolean => {
  const o = (p: [number, number], q: [number, number], r: [number, number]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};

/** Twice the signed area of a ring in metres (positive: counter-clockwise, east = x, north = y). */
export const ringArea2 = (m: [number, number][]): number => m.reduce((s, p, i) => { const q = m[(i + 1) % m.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);

/** Everything wrong with a cut's geometry, in plain words (empty: it can be drawn). */
export function cutProblems(c: Pick<SectionCut, 'kind' | 'points'>): string[] {
  const out: string[] = [];
  const pts = c.points;
  if (!Array.isArray(pts) || pts.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v)) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) return ['every point is [longitude, latitude] in degrees'];
  if (pts.length > SECTION_LIMITS.points) out.push(`at most ${SECTION_LIMITS.points} points`);
  const m = pts.map((p) => toMetres(pts[0], p));
  if (c.kind === 'line') {
    if (pts.length !== 2) return [...out, 'a line section has exactly 2 points'];
    if (Math.hypot(m[1][0], m[1][1]) < SECTION_LIMITS.minLength) out.push(`the line is shorter than ${SECTION_LIMITS.minLength} m`);
    return out;
  }
  if (pts.length < 3) return [...out, 'a cut-away box needs at least 3 points'];
  if (Math.abs(ringArea2(m)) / 2 < SECTION_LIMITS.minArea) out.push(`the area is smaller than ${SECTION_LIMITS.minArea} m²`);
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    if (j === i + 1 || (i === 0 && j === m.length - 1)) continue;
    if (segX(m[i], m[(i + 1) % m.length], m[j], m[(j + 1) % m.length])) { out.push(`the outline crosses itself (sides ${i + 1} and ${j + 1})`); return out; }
  }
  return out;
}

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, [lo, hi]: readonly [number, number], def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);

/** The project reader's part: every problem with its JSON path; clean cuts back (numbers clamped to their ranges). */
export function readSections(input: unknown, err: (p: string, m: string) => void): SectionCut[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) { err('sections', 'a list of sections'); return []; }
  if (input.length > SECTION_LIMITS.sections) err('sections', `at most ${SECTION_LIMITS.sections} sections`);
  const out: SectionCut[] = [];
  input.slice(0, SECTION_LIMITS.sections).forEach((x, i) => {
    const at = `sections[${i}]`;
    if (!isObj(x)) { err(at, '{ id, kind, points, width, floor, exag, lift, label }'); return; }
    if (typeof x.id !== 'string' || !ID.test(x.id)) { err(`${at}.id`, 'a section id (letters, digits, - _ . :)'); return; }
    if (out.some((c) => c.id === x.id)) { err(`${at}.id`, `"${x.id}" is used twice`); return; }
    if (!SECTION_KINDS.includes(x.kind as SectionKind)) { err(`${at}.kind`, '"line" or "box"'); return; }
    const kind = x.kind as SectionKind, points = x.points as LngLat[];
    const probs = cutProblems({ kind, points });
    if (probs.length) { probs.forEach((p) => err(`${at}.points`, p)); return; }
    const d = defaultCut(x.id, kind, points);
    const label = typeof x.label === 'string' ? x.label.replace(/\s+/g, ' ').trim().slice(0, SECTION_LIMITS.label) : '';
    out.push({ id: x.id, kind, points: points.map((p) => [p[0], p[1]] as LngLat), width: num(x.width, SECTION_LIMITS.width, d.width), floor: num(x.floor, SECTION_LIMITS.floor, d.floor), exag: num(x.exag, SECTION_LIMITS.exag, d.exag), lift: num(x.lift, SECTION_LIMITS.lift, d.lift), label });
  });
  return out;
}
