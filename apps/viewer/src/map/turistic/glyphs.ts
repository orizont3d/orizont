// The tourist map's own typography (theme `teren-turistic`): three open families (SIL OFL 1.1), each as MapLibre glyph
// PBFs under public/fonts/<Font Name>/<range>.pbf (built by tools/fonts/build_glyph_pbf.py) and as a WOFF2 beside
// them for the clip's canvas. A style has ONE glyphs URL (the basemap's server), so the map's transformRequest sends
// the requests for these font stacks to our files; every other stack is left alone.

/** The font stacks of the tourist map (the `text-font` values). */
export const TURISTIC_FONTS = {
  /** Zone names: a serif in capitals and small capitals, letter-spaced. */
  zone: 'Cormorant SC SemiBold',
  /** Peaks with their altitude: a small italic serif. */
  peak: 'Cormorant SemiBold Italic',
  /** Villages: a thin sans in warm gray. */
  village: 'Inter Light',
  /** Towns, contour figures, the small print. */
  text: 'Inter Regular',
} as const;

/** The 256-codepoint ranges every one of the four fonts has files for (Latin, Latin Extended A / B, punctuation). */
export const TURISTIC_RANGES = ['0-255', '256-511', '512-767', '8192-8447', '8448-8703'] as const;
/** A range we have no file for is asked from the basemap's server in this face (it has every range). */
export const TURISTIC_FALLBACK = 'Noto Sans Regular';

const OWN = new Set<string>(Object.values(TURISTIC_FONTS));
const GLYPH_URL = /^(.*\/)([^/]+)\/(\d+-\d+)\.pbf(\?.*)?$/;

/** The URL a glyph request should go to, or null to leave it as it is. `base` is the app's base URL ('/' in dev).
 *  Only a stack whose FIRST font is one of ours is rewritten: to our file for a range we have, else to the fallback
 *  face on the same server (a 404 on a range would drop the whole label). */
export function turisticGlyphUrl(url: string, base = '/'): string | null {
  const m = GLYPH_URL.exec(url);
  if (!m) return null;
  let stack: string;
  try { stack = decodeURIComponent(m[2]); } catch { return null; }
  const first = stack.split(',')[0].trim();
  if (!OWN.has(first)) return null;
  if ((TURISTIC_RANGES as readonly string[]).includes(m[3])) return `${base.replace(/\/?$/, '/')}fonts/${encodeURIComponent(first)}/${m[3]}.pbf`;
  return `${m[1]}${encodeURIComponent(TURISTIC_FALLBACK)}/${m[3]}.pbf${m[4] ?? ''}`;
}

/** The map's `transformRequest` (MapLibre calls it for every resource; only 'Glyphs' is looked at). Chain it with
 *  any other: `transformRequest: (u, t) => turisticTransformRequest(u, t) ?? other(u, t)`. */
export function turisticTransformRequest(url: string, resourceType?: string, base?: string): { url: string } | undefined {
  if (resourceType !== 'Glyphs') return undefined;
  const to = turisticGlyphUrl(url, base ?? (typeof location !== 'undefined' ? new URL(import.meta.env?.BASE_URL ?? '/', location.href).href : '/'));
  return to ? { url: to } : undefined;
}

/** The same faces for the clip's canvas (cartouche, card, scale): CSS family, weight, style and the file. */
export const TURISTIC_FACES = [
  { family: 'Cormorant SC', weight: '600', style: 'normal', file: 'Cormorant SC SemiBold/cormorantsc-semibold.woff2' },
  { family: 'Cormorant', weight: '600', style: 'italic', file: 'Cormorant SemiBold Italic/cormorant-semibolditalic.woff2' },
  { family: 'Inter', weight: '300', style: 'normal', file: 'Inter Light/inter-light.woff2' },
  { family: 'Inter', weight: '400', style: 'normal', file: 'Inter Regular/inter-regular.woff2' },
] as const;

let loading: Promise<void> | null = null;
/** Loads the canvas faces once; await it before the first frame is drawn (Play and the export alike), so no frame
 *  is ever drawn in a fallback font. A face that fails to load leaves the canvas on its fallback stack. */
export function loadTuristicFaces(base = import.meta.env?.BASE_URL ?? '/'): Promise<void> {
  if (loading) return loading;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return (loading = Promise.resolve());
  loading = Promise.all(TURISTIC_FACES.map(async (f) => {
    try {
      const face = new FontFace(f.family, `url("${base.replace(/\/?$/, '/')}fonts/${encodeURI(f.file)}") format("woff2")`, { weight: f.weight, style: f.style });
      document.fonts.add(await face.load());
    } catch { /* the fallback stack draws */ }
  })).then(() => undefined);
  return loading;
}
