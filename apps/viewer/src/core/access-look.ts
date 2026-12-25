// How the map of WHAT OPENSTREETMAP RECORDS ABOUT ACCESS is drawn. Not what is accessible:
// a place without a tag is unknown, not inaccessible, and `wheelchair=yes` is one mapper's judgment at one time.
// One hue for the districts' share (a sequential purple, no red / green meaning: recorded is not "good", unrecorded is not
// "bad"), the value of a place said by its SHAPE (filled circle, half circle, square, hollow ring) and only then by its color,
// and "nothing recorded" as a gray hollow ring on points and a hatch on areas. The marks are small seamless images the map asks
// for by name ('acc:<shape>:<fill>:<halo>', served by map/donut-icons.ts like the screentones): pure and deterministic, every
// pixel computed from its distance to the mark (4 x 4 samples), so the same bytes come out in Play and in the export.
import type { Theme } from './types';
import { oklab, parseHex } from './color';

/** The id prefix of an access mark the map draws on request. */
export const MARK_PREFIX = 'acc:';
export const MARK_SHAPES = ['dot', 'half', 'square', 'hollow', 'tick', 'sound'] as const;
export type MarkShape = (typeof MARK_SHAPES)[number];
/** One mark is 12 CSS px, drawn at 2x. */
export const MARK_PX = 24;
export const MARK_PIXEL_RATIO = 2;

/** The share of places with any wheelchair information: three classes with round breaks (percent). Under the minimum of places
 *  the pipeline writes null, drawn as the hatch (pipeline/sources/access_osm.py MIN_PLACES). */
export const BREAKS = [10, 20] as const;
export const OPACITY = 0.8;

export interface AccessColors {
  /** The three classes of the share, low to high. */
  ramp: [string, string, string];
  /** The places' values: step-free (yes, designated), partly (limited), steps (no), nothing recorded (no tag). */
  yes: string; limited: string; no: string; none: string;
  /** "Nothing recorded" on areas (the hatch's lines) and the districts' outline. */
  hatch: string; outline: string;
  /** The ring of background around every mark, so it reads over any fill. */
  halo: string;
}

// Light: Okabe-Ito blue, a darker orange for AA on paper, near-black, a mid gray; ColorBrewer Purples. Dark: the light members of
// the same families, and the ramp running the other way (more = lighter on a dark map).
const LIGHT = { ramp: ['#d4d1ea', '#9e9ac8', '#5b3a97'], yes: '#0072B2', limited: '#A65F00', no: '#1F1F1F', none: '#737373', hatch: '#6B6B6B' } as const;
const DARK = { ramp: ['#3b2f63', '#6a5bb0', '#b7acf0'], yes: '#56B4E9', limited: '#E69F00', no: '#EDEDED', none: '#8C8C8C', hatch: '#9A9A9A' } as const;

const solid = (c: string | undefined, fallback: string) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback);

export function accessColors(t: Pick<Theme, 'mode' | 'palette'> & { ui?: Record<string, string> }): AccessColors {
  const base = t.mode === 'dark' ? DARK : LIGHT;
  const bg = solid(t.palette?.bg, t.mode === 'dark' ? '#040e14' : '#f3f6f7');
  return { ramp: [...base.ramp] as [string, string, string], yes: base.yes, limited: base.limited, no: base.no, none: base.none, hatch: base.hatch,
    outline: solid(t.ui?.['text-secondary'], t.mode === 'dark' ? '#B8C4CC' : '#3f5661'), halo: bg };
}

/** The class of a share (0, 1, 2) or null for no share. */
export function shareClass(pct: number | null | undefined): 0 | 1 | 2 | null {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null;
  return pct < BREAKS[0] ? 0 : pct < BREAKS[1] ? 1 : 2;
}

/** The class labels with their numbers and unit. */
export const CLASS_LABEL: Record<'en' | 'ro', [string, string, string]> = {
  en: [`under ${BREAKS[0]}%`, `${BREAKS[0]} to ${BREAKS[1]}%`, `${BREAKS[1]}% or more`],
  ro: [`sub ${BREAKS[0]} %`, `între ${BREAKS[0]} și ${BREAKS[1]} %`, `${BREAKS[1]} % sau mai mult`],
};

const hex6 = (c: string) => c.replace('#', '').toLowerCase();
export const markId = (shape: MarkShape, fill: string, halo: string) => `${MARK_PREFIX}${shape}:${hex6(fill)}:${hex6(halo)}`;

export function parseMark(id: string): { shape: MarkShape; fill: [number, number, number]; halo: [number, number, number] } | null {
  const m = /^acc:(dot|half|square|hollow|tick|sound):([0-9a-fA-F]{6}):([0-9a-fA-F]{6})$/.exec(id);
  if (!m) return null;
  const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  return { shape: m[1] as MarkShape, fill: rgb(m[2]), halo: rgb(m[3]) };
}

/** Which part of the mark a point (x, y, in px from the image's top left) falls in: 2 = the mark, 1 = its halo, 0 = nothing. */
export function markPart(shape: MarkShape, x: number, y: number): 0 | 1 | 2 {
  const c = MARK_PX / 2, dx = x - c, dy = y - c, d = Math.hypot(dx, dy);
  switch (shape) {
    case 'dot': return d <= 7 ? 2 : d <= 8.6 ? 1 : 0;
    // a ring with its left half filled (Wheelmap's "limited"); the right half's inside is the halo, so it never reads as a dot
    case 'half': return d <= 7 && (dx <= 0 || d >= 5.4) ? 2 : d <= 8.6 ? 1 : 0;
    case 'square': return Math.max(Math.abs(dx), Math.abs(dy)) <= 6 ? 2 : Math.max(Math.abs(dx), Math.abs(dy)) <= 7.6 ? 1 : 0;
    // nothing recorded: a hollow ring, the inside left to the map (halo inside and out)
    case 'hollow': return d >= 4.6 && d <= 6.6 ? 2 : d >= 3.2 && d <= 8.2 ? 1 : 0;
    // a short upright bar: "this crossing records it"
    case 'tick': return Math.abs(dx) <= 1.7 && Math.abs(dy) <= 6.5 ? 2 : Math.abs(dx) <= 3.3 && Math.abs(dy) <= 8.1 ? 1 : 0;
    case 'sound': {
      // a dot at the left and two arcs to its right (a sound): the signal records a sound for blind pedestrians
      const sx = x - (c - 4), sy = dy, sd = Math.hypot(sx, sy), ang = Math.abs(Math.atan2(sy, sx));
      const arc = (r: number, w: number) => Math.abs(sd - r) <= w && ang <= 0.95;
      if (sd <= 3.6 || arc(7, 0.9) || arc(10.4, 0.9)) return 2;
      if (sd <= 5.2 || arc(7, 2.4) || arc(10.4, 2.2)) return 1;
      return 0;
    }
  }
}

export interface MarkImage { width: number; height: number; data: Uint8Array }

/** The mark of an id as RGBA bytes (straight alpha), or null when the id is not one. */
export function accessMark(id: string): MarkImage | null {
  const p = parseMark(id);
  if (!p) return null;
  const s = MARK_PX, data = new Uint8Array(s * s * 4), n = 4;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let fill = 0, halo = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const part = markPart(p.shape, x + (i + 0.5) / n, y + (j + 0.5) / n);
      if (part === 2) fill++; else if (part === 1) halo++;
    }
    const a = (fill + halo) / (n * n);
    if (a === 0) continue;
    const f = fill / (fill + halo), k = (y * s + x) * 4;
    for (let ch = 0; ch < 3; ch++) data[k + ch] = Math.round(f * p.fill[ch] + (1 - f) * p.halo[ch]);
    data[k + 3] = Math.round(255 * a);
  }
  return { width: s, height: s, data };
}

/** The OKLab hue angle of a color, degrees 0..360 (purple ~ 290-310, red ~ 20-30, green ~ 140-150). */
export function oklabHue(hex: string): number {
  const [, a, b] = oklab(parseHex(hex) ?? [0, 0, 0]);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}
