import { WATER_FONT_FACES } from './streets';

const OWN = new Set<string>(Object.keys(WATER_FONT_FACES));
/** The server's face when a stack has nothing after ours. */
export const FACE_FALLBACK = 'Noto Sans Regular';
const GLYPH_URL = /^(.*\/)([^/]+)\/(\d+-\d+)\.pbf(\?.*)?$/;

/** The URL a glyph request should go to, or null to leave it as it is: only a stack whose first font is one of our
 *  faces is rewritten, to the fonts after ours (in their order), on the same server. */
export function faceGlyphUrl(url: string): string | null {
  const m = GLYPH_URL.exec(url);
  if (!m) return null;
  let stack: string;
  try { stack = decodeURIComponent(m[2]); } catch { return null; }
  const fonts = stack.split(',').map((f) => f.trim()).filter(Boolean);
  if (!fonts.length || !OWN.has(fonts[0])) return null;
  const rest = fonts.filter((f) => !OWN.has(f));
  return `${m[1]}${encodeURIComponent((rest.length ? rest : [FACE_FALLBACK]).join(','))}/${m[3]}.pbf${m[4] ?? ''}`;
}

/** The map's `transformRequest` for these stacks (only 'Glyphs' is looked at); chain it after the others. */
export function faceGlyphTransformRequest(url: string, resourceType?: string): { url: string } | undefined {
  if (resourceType !== 'Glyphs') return undefined;
  const to = faceGlyphUrl(url);
  return to ? { url: to } : undefined;
}
