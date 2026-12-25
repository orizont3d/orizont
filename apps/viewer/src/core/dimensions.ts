// Architectural dimension lines in 3D: hairlines in ink with a short tick at each end and a label in metres, beside
// the object of the step. The measures are never typed in a story: each line names a manifest stat
// (`statue.height_m`), and a stat the place does not have draws no line (null over wrong). This file is the geometry,
// pure and tested; three/dimensions-layer.ts draws it in the map's WebGL context.
import { statOf, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from './types';

export interface DimensionLine {
  /** 'height': a vertical line beside the object, from the ground to its top; 'width': a horizontal line on the ground
   *  in front of it, across the view. */
  kind: 'height' | 'width';
  /** The measure, as `<layer>.<stat>` of the place's manifest (metres); the rounding suffixes of statOf apply. */
  value: string;
  /** Written before the number ('Ø' for a diameter). */
  prefix?: string;
}

export interface DimensionsLook {
  enabled: boolean;
  lines: DimensionLine[];
  /** Where the object stands ([lng, lat]); none: the step's focus. */
  at: [number, number] | null;
  /** The ink, and how opaque the hairlines are (the demo's 0.65). */
  color: string;
  opacity: number;
  /** Metres between the object's outline and its dimension lines. */
  gap: number;
}

/** fx.dimensions: off by default; a step turns it on with its lines. */
export const DIMENSIONS: DimensionsLook = { enabled: false, lines: [], at: null, color: '#2b2e31', opacity: 0.65, gap: 0.6 };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The look from a resolved fx object (fx.dimensions over the defaults; nothing there: off). */
export function dimensionsOf(fx: unknown): DimensionsLook {
  const d = isObj(fx) && isObj(fx.dimensions) ? fx.dimensions : {};
  const lines = Array.isArray(d.lines) ? d.lines.filter((l): l is DimensionLine => isObj(l) && (l.kind === 'height' || l.kind === 'width') && typeof l.value === 'string') : [];
  const at = Array.isArray(d.at) && d.at.length === 2 && d.at.every((n) => typeof n === 'number') ? (d.at as [number, number]) : null;
  return {
    enabled: d.enabled === true,
    lines,
    at,
    color: typeof d.color === 'string' && d.color ? d.color : DIMENSIONS.color,
    opacity: typeof d.opacity === 'number' ? d.opacity : DIMENSIONS.opacity,
    gap: typeof d.gap === 'number' ? d.gap : DIMENSIONS.gap,
  };
}

/** A measure from the manifest (`layer.stat`), in metres; null when the place does not have it or it is not a
 *  positive number. */
export function measureOf(manifest: Manifest | null, key: string): number | null {
  const dot = key.indexOf('.');
  if (!manifest || dot < 1) return null;
  const v = statOf(manifest[key.slice(0, dot)]?.stats, key.slice(dot + 1));
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

/** The label: the measure to two decimals under 10 m, one above, as the reader writes numbers ("2,35 m"). */
export function dimensionLabel(metres: number, lang: Lang, prefix = ''): string {
  const digits = metres < 10 ? 2 : 1;
  const n = metres.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${prefix ? `${prefix} ` : ''}${n} m`;
}

export interface DimensionLabel { text: string; /** Where it sits, in the object's frame (metres): its centre, or with `right` the middle of its right edge. */ at: [number, number, number]; /** Its height (metres). */ size: number; right?: boolean }
export interface DimensionDrawing { /** Pairs of points (x, y, z, x, y, z), in the object's frame: x across the view, y away from the camera, z up. */ segments: number[]; labels: DimensionLabel[] }

/** The lines, ticks and labels for an object `height` tall and `width` wide (null: that line is not drawn), standing
 *  at the origin, seen from -y. The ticks and the labels scale with the object (the demo's 0.35 m ticks on 16.8 m). */
export function dimensionDrawing(height: number | null, width: number | null, gap: number, texts: { height?: string; width?: string }): DimensionDrawing {
  const size = Math.max(height ?? 0, width ?? 0);
  const segments: number[] = [];
  const labels: DimensionLabel[] = [];
  if (size <= 0) return { segments, labels };
  const tick = Math.max(0.04, size * 0.021);
  const text = Math.max(0.1, size * 0.055);
  const half = (width ?? 0) / 2;
  if (height !== null) {
    const x = -(half + gap + (width === null ? size * 0.25 : 0));
    segments.push(x, 0, 0, x, 0, height);
    segments.push(x - tick, 0, 0, x + tick, 0, 0, x - tick, 0, height, x + tick, 0, height);
    labels.push({ text: texts.height ?? '', at: [x - tick * 2, 0, height / 2], size: text, right: true });
  }
  if (width !== null) {
    const y = -(half + gap), z = Math.min(0.03, size * 0.005);
    segments.push(-half, y, z, half, y, z);
    segments.push(-half, y, z, -half, y, z + tick * 2, half, y, z, half, y, z + tick * 2);
    labels.push({ text: texts.width ?? '', at: [0, y, z + tick * 2 + text * 0.9], size: text });
  }
  return { segments, labels };
}

/** The whole drawing for a look and a manifest: the measures read, the labels written; null when nothing is drawn. */
export function dimensionsFor(look: DimensionsLook, manifest: Manifest | null, lang: Lang): DimensionDrawing | null {
  if (!look.enabled) return null;
  const h = look.lines.find((l) => l.kind === 'height'), w = look.lines.find((l) => l.kind === 'width');
  const hm = h ? measureOf(manifest, h.value) : null, wm = w ? measureOf(manifest, w.value) : null;
  if (hm === null && wm === null) return null;
  return dimensionDrawing(hm, wm, look.gap, {
    height: hm === null ? undefined : dimensionLabel(hm, lang, h?.prefix),
    width: wm === null ? undefined : dimensionLabel(wm, lang, w?.prefix),
  });
}
