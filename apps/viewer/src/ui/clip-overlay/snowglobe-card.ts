// The snow globe's own chart card, an opt-in (`clip.cardStyle: 'snowglobe'`).
//  - the frame: a glass edge in the colours of the globe's stand (a light lacquered ceramic, white to slate #8fa3b8):
//    a slate line, a thin light rim inside it and a second inner line, rounder corners, a soft gloss at the top;
//  - the type: the titles in Fraunces 600, the numbers and labels in Inter with tabular figures, the dek in Inter
//    Light (all OFL, already bundled: src/assets/fonts, public/fonts/inter, public/fonts/Inter Light).
// The charts are rasterised from a standalone SVG (ui/chart-image.ts), which sees no page font: the faces are embedded
// in its style as data URIs (globeChartCss). Every other story keeps the kit's card as it was.
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const GLOBE_TITLE_FACE = `'Fraunces', Georgia, 'Times New Roman', serif`;
export const GLOBE_UI_FACE = `'Inter TimeWalk', 'Inter', system-ui, sans-serif`;
/** The chart card's canvas faces: the headline in Fraunces 600, the dek in Inter Light (ui/clip-layout.ts cardFont). */
export const GLOBE_CHART_FACE = { title: GLOBE_TITLE_FACE, note: GLOBE_UI_FACE, noteWeight: 300 } as const;
/** The stand's slate and the rim's light. */
export const GLOBE_SLATE = '#8fa3b8';
export const GLOBE_RIM = '#ffffff';
/** The corner's radius in units of the card's body text (the kit's is 0.5). */
export const GLOBE_RADIUS = 1.1;

export const isGlobeCard = (s: { clip?: { cardStyle?: string } } | null | undefined): boolean => s?.clip?.cardStyle === 'snowglobe';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

interface Face { family: string; weight: number; url: () => string; range?: string; /** embedded in the charts' SVG */ svg?: boolean }
const pub = (p: string) => `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}fonts/${p}`;
/** The faces of the card, from the files already in the repo (Fraunces has ă ș ț in its latin-ext file, Inter too). */
export const GLOBE_FACES: Face[] = [
  { family: 'Fraunces', weight: 600, url: () => new URL('../../assets/fonts/fraunces-latin-ext-600-normal.woff2', import.meta.url).href, range: LATIN_EXT, svg: true },
  { family: 'Fraunces', weight: 600, url: () => new URL('../../assets/fonts/fraunces-latin-600-normal.woff2', import.meta.url).href, range: LATIN, svg: true },
  { family: 'Inter TimeWalk', weight: 400, url: () => pub('inter/inter-latin-ext-400-normal.woff2'), range: LATIN_EXT, svg: true },
  { family: 'Inter TimeWalk', weight: 400, url: () => pub('inter/inter-latin-400-normal.woff2'), range: LATIN, svg: true },
  { family: 'Inter TimeWalk', weight: 600, url: () => pub('inter/inter-latin-ext-600-normal.woff2'), range: LATIN_EXT, svg: true },
  { family: 'Inter TimeWalk', weight: 600, url: () => pub('inter/inter-latin-600-normal.woff2'), range: LATIN, svg: true },
  { family: 'Inter TimeWalk', weight: 300, url: () => pub('Inter%20Light/inter-light.woff2') },
];

let loading: Promise<void> | null = null;
/** Loads the card's faces for the canvas BEFORE the card is measured and drawn (the faces are added to document.fonts
 *  at once, so `document.fonts.ready` waits for them too). Nothing to do on other days or without a document (tests). */
export function ensureGlobeFonts(story: { clip?: { cardStyle?: string } } | null | undefined): Promise<void> {
  if (!isGlobeCard(story) || typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts?.add) return Promise.resolve();
  return (loading ??= Promise.all(GLOBE_FACES.map((f) => {
    const face = new FontFace(f.family, `url("${f.url()}") format("woff2")`, { weight: String(f.weight), style: 'normal', ...(f.range ? { unicodeRange: f.range } : {}) });
    document.fonts.add(face);
    return face.load().catch(() => undefined);   // the fallback face draws
  })).then(() => undefined));
}

/** The rules a chart's standalone SVG gets on this card, after the chart's own (ui/chart-image.ts): `faces` are the
 *  @font-face rules with the files inlined. Pure. */
export function globeChartRules(faces = ''): string {
  return `${faces}.chart-text,.chart-text.ui{font-family:${GLOBE_UI_FACE};font-variant-numeric:tabular-nums;font-feature-settings:'tnum' 1}.chart-text.chart-title{font-family:${GLOBE_TITLE_FACE};font-weight:600;font-variant-numeric:normal;font-feature-settings:normal}`;
}

const b64 = (buf: ArrayBuffer) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
let css: Promise<string> | null = null;
/** The SVG's style for this card with the faces embedded (fetched once; a face that cannot be fetched is left out and
 *  the fallback draws). */
export function globeChartCss(): Promise<string> {
  return (css ??= Promise.all(GLOBE_FACES.filter((f) => f.svg).map(async (f) => {
    try {
      const r = await fetch(f.url()); if (!r.ok) return '';
      return `@font-face{font-family:'${f.family}';font-style:normal;font-weight:${f.weight};src:url(data:font/woff2;base64,${b64(await r.arrayBuffer())}) format('woff2');${f.range ? `unicode-range:${f.range};` : ''}}`;
    } catch { return ''; }
  })).then((faces) => globeChartRules(faces.join(''))));
}

/** The glass edge over the card's own panel (already filled by the caller): the lacquer's tint, white at the top to
 *  the stand's slate at the foot, a gloss band at the top, then the slate line, the light rim inside it and the
 *  second inner line. `u`: the card's body text size; the lines keep at least 2 / 1.5 px on screen whatever the card's
 *  scale (9:16 included). */
export function drawGlobeGlass(g: Ctx, r: { x: number; y: number; w: number; h: number }, radius: number, u: number, alpha: number) {
  const k = Math.abs((g as { getTransform?: () => { a: number } }).getTransform?.()?.a ?? 1) || 1;
  const rim = Math.max(2 / k, u * 0.1), inner = Math.max(1.5 / k, u * 0.06), inset = u * 0.42;
  const rr = (d: number) => { g.beginPath(); g.roundRect(r.x + d, r.y + d, r.w - 2 * d, r.h - 2 * d, Math.max(0, radius - d)); };
  g.save();
  g.globalAlpha = alpha;
  const tint = g.createLinearGradient(0, r.y, 0, r.y + r.h);
  tint.addColorStop(0, 'rgba(255,255,255,0.5)'); tint.addColorStop(0.6, 'rgba(226,234,242,0.2)'); tint.addColorStop(1, 'rgba(143,163,184,0.22)');
  rr(0); g.fillStyle = tint; g.fill();
  g.save();
  rr(0); g.clip();
  const gh = Math.min(r.h * 0.28, u * 3.2), gloss = g.createLinearGradient(0, r.y, 0, r.y + gh);
  gloss.addColorStop(0, 'rgba(255,255,255,0.55)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gloss; g.fillRect(r.x, r.y, r.w, gh);
  g.restore();
  g.strokeStyle = GLOBE_SLATE; g.lineWidth = rim * 1.5; rr(0); g.stroke();
  g.strokeStyle = GLOBE_RIM; g.lineWidth = rim; g.globalAlpha = alpha * 0.95; rr(rim * 1.25); g.stroke();
  g.strokeStyle = GLOBE_SLATE; g.lineWidth = inner; g.globalAlpha = alpha * 0.6; rr(inset); g.stroke();
  g.restore();
}
