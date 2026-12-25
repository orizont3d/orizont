// Old Standard TT (titles, the cartouche, the regions in spaced capitals) and Libre Caslon Text (labels, the waters in
// italic), both SIL OFL 1.1. Same plan as the tourist map: MapLibre glyph PBFs under public/fonts/<Font
// Name>/<range>.pbf (tools/fonts/build_glyph_pbf.py) and a WOFF2 beside them for the clip's canvas. The ranges cover
// the Romanian ș ț (512-767 holds the comma-below forms), the Hungarian ő ű (256-511) and the punctuation (8192-8447);
// a range we have no file for goes to the basemap's server in a fallback face.

/** The font stacks of the 1918 map (the `text-font` values). */
export const HARTA1918_FONTS = {
  /** Titles, the cartouche, the regions (spaced capitals). */
  title: 'Old Standard TT Bold',
  /** Region and city names. */
  name: 'Old Standard TT Regular',
  /** The secondary regions (Banat, Crișana, Maramureș) in italic. */
  nameItalic: 'Old Standard TT Italic',
  /** Labels and the small print. */
  label: 'Libre Caslon Text Regular',
  /** The waters, in italic on the curve. */
  water: 'Libre Caslon Text Italic',
} as const;

export const HARTA1918_RANGES = ['0-255', '256-511', '512-767', '8192-8447', '8448-8703'] as const;
export const HARTA1918_FALLBACK = 'Noto Sans Regular';

const OWN = new Set<string>(Object.values(HARTA1918_FONTS));
const GLYPH_URL = /^(.*\/)([^/]+)\/(\d+-\d+)\.pbf(\?.*)?$/;

/** The URL a glyph request should go to, or null to leave it as it is (only a stack whose FIRST font is ours). */
export function harta1918GlyphUrl(url: string, base = '/'): string | null {
  const m = GLYPH_URL.exec(url);
  if (!m) return null;
  let stack: string;
  try { stack = decodeURIComponent(m[2]); } catch { return null; }
  const first = stack.split(',')[0].trim();
  if (!OWN.has(first)) return null;
  if ((HARTA1918_RANGES as readonly string[]).includes(m[3])) return `${base.replace(/\/?$/, '/')}fonts/${encodeURIComponent(first)}/${m[3]}.pbf`;
  return `${m[1]}${encodeURIComponent(HARTA1918_FALLBACK)}/${m[3]}.pbf${m[4] ?? ''}`;
}

/** The map's `transformRequest` for these faces; chain it: `turisticTransformRequest(u, t) ?? harta1918TransformRequest(u, t)`. */
export function harta1918TransformRequest(url: string, resourceType?: string, base?: string): { url: string } | undefined {
  if (resourceType !== 'Glyphs') return undefined;
  const to = harta1918GlyphUrl(url, base ?? (typeof location !== 'undefined' ? new URL(import.meta.env?.BASE_URL ?? '/', location.href).href : '/'));
  return to ? { url: to } : undefined;
}

/** The same faces for the clip's canvas (cartouche, card, scale). Libre Caslon Text is a variable font (wght 400-700). */
export const HARTA1918_FACES = [
  { family: 'Old Standard TT', weight: '400', style: 'normal', file: 'Old Standard TT Regular/oldstandardtt-regular.woff2' },
  { family: 'Old Standard TT', weight: '700', style: 'normal', file: 'Old Standard TT Bold/oldstandardtt-bold.woff2' },
  { family: 'Old Standard TT', weight: '400', style: 'italic', file: 'Old Standard TT Italic/oldstandardtt-italic.woff2' },
  { family: 'Libre Caslon Text', weight: '400 700', style: 'normal', file: 'Libre Caslon Text Regular/librecaslontext-regular.woff2' },
  { family: 'Libre Caslon Text', weight: '400 700', style: 'italic', file: 'Libre Caslon Text Italic/librecaslontext-italic.woff2' },
] as const;

let loading: Promise<void> | null = null;
/** Loads the canvas faces once; await it before the first frame (Play and the export alike). A face that fails leaves the fallback stack. */
export function loadHarta1918Faces(base = import.meta.env?.BASE_URL ?? '/'): Promise<void> {
  if (loading) return loading;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return (loading = Promise.resolve());
  loading = Promise.all(HARTA1918_FACES.map(async (f) => {
    try {
      const face = new FontFace(f.family, `url("${base.replace(/\/?$/, '/')}fonts/${encodeURI(f.file)}") format("woff2")`, { weight: f.weight, style: f.style });
      document.fonts.add(await face.load());
    } catch { /* the fallback stack draws */ }
  })).then(() => undefined);
  return loading;
}
