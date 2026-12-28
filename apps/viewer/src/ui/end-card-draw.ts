// Loaded only by the export and Play. The ring's geometry is core/end-card.ts.
import { DAYS, LATE_THEMES, SERIES_TITLE, boxState, dayLabel, type AppEnd, type BoxState } from '@od/story-scene/start/core/end-card';
import { layoutRing, type RingCard } from '@od/story-scene/start/core/start-ring-layout';
import { safeInsets } from '../core/series-cards';

type Box = RingCard & { state: BoxState };
import type { Format } from '../core/series-cards';
import type { Story } from '../core/stories';
import type { CardColors } from './draw-cards';
import { sourceRows } from './clip-layout';
import { miniGlobe } from './mini-globe-draw';
import { PROFILE } from '../core/profile';
import { COMMUNITIES, communitiesOf, lines } from '../core/constellation';
import { thumbs } from './story-thumbs';
import { seriesRing } from '../core/series-days';
import { startCreditClip } from '../core/start-credit';
import type { HomeCity } from '@od/story-scene/start/globe-start/city-markers';
import { orNull } from '../core/with-timeout';

/** A place's name on the ending's globe, at its dot (frame px); `focus`: the clip's own place. */
export interface EndLabel { name: string; x: number; y: number; focus: boolean }

/** The frame's top left corner taken by the page's own panel (Story), frame px: no text and no card of the ring under it. */
export interface EndClear { w: number; h: number }

export interface EndAssets { day: number; clear?: EndClear; /** Under the day: whose work it is inspired by, and what it took (core/series-days.ts). */ inspired?: string | null; lang: 'ro' | 'en'; /** The start globe scene's frame (the sky and the globe), the frame's size. */ sky?: CanvasImageSource | null; /** The places' names on it. */ labels?: EndLabel[]; /** Without the scene (no WebGL): the old globe disc. */ globe: OffscreenCanvas | null; thumbs: (ImageBitmap | null)[]; themes: string[]; /** The day's first data source (bottom right). */ source?: string | null; /** The data communities' lines through the ring. */ constellation?: { lines: { label: string; days: number[] }[] } | null; logo?: ImageBitmap | null; /** The clean YouTube variant: the platform's captions over the foot (core/series-cards.ts safeInsets). */ captions?: boolean; /** The full cartouche of the final frame (core/final-cartouche.ts): the map's title, scale, north, projection. */ cartouche?: import('../core/final-cartouche').FinalCartouche | null; app?: AppEnd | null }

async function bitmap(url: string | undefined): Promise<ImageBitmap | null> {
  if (!url) return null;
  try { return await createImageBitmap(await (await fetch(url)).blob()); } catch { return null; }
}

/** The start globe scene for the ending: the frame (its format and size, `scale` its pixels per frame pixel, Play's
 *  screen), the clip's moment (the Sun and the clouds) and the places named on the globe. */
export interface EndScene { w: number; h: number; format: Format; scale?: number; when: Date; cities: HomeCity[] }

/** Everything the ending draws, once per clip: the scene (else the globe disc) at the clip's size, a thumbnail for
 *  every day up to the clip's (the clip's place first, else the day's other place), the 30 themes. */
/** Seconds the end card waits for its globe still (globe-start/still.ts) before the flat disc stands in. */
export const STILL_S = 25;

export async function prepareEndCard(story: Story, all: Story[], centre: [number, number], globePx: number, lang: 'ro' | 'en', source: string | null = null, creditsOf?: (s: Story) => string[], scene?: EndScene, app: AppEnd | null = null): Promise<EndAssets> {
  const day = story.day;
  const ofDay = (d: number) => all.filter((s) => s.day === d).sort((a, b) => Number(!!b.posted) - Number(!!a.posted) || Number(b.place === story.place) - Number(a.place === story.place));
  const series = seriesRing(story);
  const themes = Array.from({ length: DAYS }, (_, i) => series?.theme(i + 1) ?? ofDay(i + 1)[0]?.challenge ?? LATE_THEMES[i + 1] ?? '');
  const ringThumbs = (story.clip as { ringThumbs?: Record<string, string> } | undefined)?.ringThumbs ?? {};
  const thumbId = (d: number) => (ringThumbs[String(d)] && thumbs[ringThumbs[String(d)]] ? ringThumbs[String(d)] : (d === day ? story : ofDay(d)[0])?.id ?? '');
  // The app's neutral end has no ring, so no thumbnail is fetched for it.
  const shots = await Promise.all(Array.from({ length: DAYS }, (_, i) => (!app && i + 1 <= day ? bitmap(series?.picture(i + 1) ?? thumbs[thumbId(i + 1)]) : Promise.resolve(null))));
  // The light one-colour logo, rasterised once at the clip's scale.
  const logo = await (async () => {
    try { const img = new Image(); img.src = `${import.meta.env.BASE_URL}brand/maptheclouds-mark-light.svg`; await img.decode(); return await createImageBitmap(img, { resizeWidth: 600, resizeHeight: 140 }); } catch { return null; }
  })();
  // The start globe's own scene, one frame (its chunk shared with the start page); the disc only where it cannot be made.
  let sky: OffscreenCanvas | null = null, labels: EndLabel[] = [];
  if (scene) {
    const k = scene.scale ?? 1;
    const { globeStill } = await import('@od/story-scene/start/globe-start/still');
    // At most STILL_S s, else the flat card's disc (the clip goes on, a warning says why).
    const still = await orNull(globeStill({ width: scene.w * k, height: scene.h * k, when: scene.when, lng: centre[0], lat: centre[1], radiusPx: (globePx / 2) * k, cy: scene.h * END_GLOBE_CY * k, cities: scene.cities, focus: story.place, accent: '#ff6a00' }), STILL_S, 'the end card globe still');
    if (still) { sky = still.image; labels = still.labels.map((l) => ({ name: l.name, x: l.x / k, y: l.y / k, focus: l.focus })); }
  }
  const globe = sky ? null : await orNull(miniGlobe(import.meta.env.BASE_URL, centre[0], centre[1], Math.round(globePx)), 15, 'the end card disc');
  let constellation: EndAssets['constellation'] = null;
  if (day === DAYS && PROFILE === 'public' && creditsOf && !app) {
    const byDay = new Map<number, string[]>();
    for (let d = 1; d <= DAYS; d++) {
      const ofD = all.filter((s) => s.day === d);
      byDay.set(d, [...new Set(ofD.flatMap((s) => communitiesOf(creditsOf(s))))]);
    }
    constellation = { lines: lines(byDay).map((l) => ({ label: COMMUNITIES.find((c) => c.id === l.id)![lang], days: l.days })) };
  }
  return { day, lang, sky, labels, globe, thumbs: shots, themes, inspired: series?.inspired(lang) ?? null, source, constellation, logo, ...(app ? { app } : {}) };
}

/** The map's globe measured off a frame of the fly-out: the width of what the map drew along the row `y` (its space
 *  transparent, map/fly-out-look.ts SPACE_SKY), half of it, in the canvas's pixels; null when the globe runs off the
 *  canvas (both edges must be clear) or nothing is drawn. One row read back, cheap. */
export function globeWidthOn(map: HTMLCanvasElement, y: number): number | null {
  const w = map.width;
  if (!w || y < 0 || y >= map.height) return null;
  const row = new OffscreenCanvas(w, 1), g = row.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(map, 0, -Math.round(y));
  const a = g.getImageData(0, 0, w, 1).data;
  let first = -1, last = -1;
  for (let x = 0; x < w; x++) if (a[x * 4 + 3] > 8) { if (first < 0) first = x; last = x; }
  if (first <= 0 || last >= w - 1) return null;
  return (last - first + 1) / 2;
}

/** The globe's diameter on the frame: a third of the height wide, under half the width tall. */
export const endGlobePx = (w: number, h: number, format: Format) => (format === '9x16' ? w * 0.46 : h * 0.34);
/** The globe's centre, a share of the frame's height (a little above the middle; the fly-out lands the map there). */
export const END_GLOBE_CY = 0.42;

/** The ring's boxes on the frame (the start page's flat ring, core/start-ring-layout.ts), back to front. */
/** `ringBottom`: the text block's top (endLayout), the ring kept above it. In 9:16 narrower, its boxes left of the
 *  platform's buttons (the right 14%), still centred on the globe. */
export function endRing(day: number, w: number, h: number, format: Format, ringBottom = 1, clear?: EndClear): Box[] {
  const at = (ry: number) => layoutRing(day, 0, w, h, 0, false, format === '9x16' ? { base: w * 0.13, cy: 0.42, rx: 0.3, ry: 0.12, bottom: Math.min(0.62, ringBottom) } : { base: h * 0.085, cy: 0.42, rx: 0.4, ry, bottom: Math.min(0.74, ringBottom) });
  // A panel in the frame's corner: the ring flatter, until no card is under it.
  let ry = 0.26, cards = at(ry);
  while (clear && format !== '9x16' && ry > 0.1 && cards.some((b) => b.x - b.w / 2 < clear.w && b.y - b.h / 2 < clear.h)) cards = at(ry -= 0.02);
  return cards
    .map((b) => ({ ...b, state: boxState(b.day, day) }))
    .sort((p, q) => p.depth - q.depth);
}

export function endTop(g: Pick<CanvasRenderingContext2D, 'measureText' | 'font'>, w: number, h: number, format: Format, lang: 'ro' | 'en', c: Pick<CardColors, 'ui' | 'mono'>, clear?: EndClear) {
  const tall = format === '9x16', inset = safeInsets(format);
  const titleSize = Math.max(13, Math.round(tall ? w * 0.03 : h * 0.02));
  const creditSize = Math.max(12, Math.round(tall ? w * 0.016 : h * 0.0125));
  const top = h * inset.top;
  // Centred on the frame, so what the panel takes on the left is left free on the right too.
  const room = Math.min(w * (1 - 2 * Math.max(inset.left, inset.right)), clear && clear.h > top ? w - 2 * clear.w : w);
  g.font = `400 ${creditSize}px ${c.ui}`;
  const lines: string[] = [];
  for (const word of startCreditClip(lang).split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const creditY = top + titleSize * 1.6;
  return { titleSize, titleY: top, creditSize, creditY, lines, lead: creditSize * 1.35, room, bottom: creditY + lines.length * creditSize * 1.35 };
}

/** What of the ending has come in (core/ending.ts): the ring, the text (the signature, the giant, the corners) and
 *  the day's thumbnail, each 0-1. */
export interface EndShow { ring: number; text: number; thumb: number;
  /** During the fly-out's hand-over, only the sky and its globe, `scale` times its size about the globe's centre, which
   *  stands `e` of the way from the frame's middle to its own place (as the map's padding). */
  globe?: { scale: number; e: number };
  /** The places' names (0-1), coming in after the landing. */
  labels?: number }
const ALL: EndShow = { ring: 1, text: 1, thumb: 1 };

/** One frame of the ending, `t` seconds into its hold. */
export interface EndLine { text: string; font: string; x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline; max: number; alpha: number }
/** Greedy word wrap at `max` px, at most `rows` rows (the last one keeps the rest). */
export function wrapRows(text: string, max: number, measure: (s: string) => number, rows = 2): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && measure(next) > max && out.length < rows - 1) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
export function endLayout(g: Pick<CanvasRenderingContext2D, 'font' | 'measureText'>, w: number, h: number, format: Format, a: Pick<EndAssets, 'day' | 'lang' | 'inspired' | 'source' | 'logo' | 'captions' | 'cartouche' | 'app'>, c: Pick<CardColors, 'ui' | 'mono' | 'display'>) {
  const tall = format === '9x16';
  const s = safeInsets(format, a.captions), L = s.left * w, R = w - s.right * w, B = h - s.bottom * h, cx = w / 2;
  const lines: EndLine[] = [];
  const small = Math.round(tall ? w * 0.024 : h * 0.017), fSmall = `400 ${small}px ${c.mono}`;
  // The source keeps the last row, on the right; the logo stands on it on the left, or above it where the source reaches.
  g.font = fSmall;
  const srcSize = tall ? Math.round(w * 0.0205) : small, fSrc = `400 ${srcSize}px ${c.mono}`;
  g.font = fSrc;
  const measure = (t: string) => g.measureText(t).width;
  const narrow = Math.min(w * 0.44, R - L);
  const one = a.source && measure(a.source) <= narrow;
  const srcMax = one ? narrow : R - L;
  // A dataset at a time (each kept whole); where that takes more than two rows, a word at a time.
  const byData = a.source ? sourceRows(a.source, srcMax, measure) : [];
  const byWords = (text: string) => text.split(' ').reduce<string[]>((rows, word) => {
    const last = rows[rows.length - 1];
    if (last !== undefined && measure(`${last} ${word}`) <= srcMax) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word);
    return rows;
  }, []);
  const src = a.source && byData.length > 2 ? byWords(a.source) : byData;
  const srcW = src.length ? Math.min(Math.max(...src.map((r) => g.measureText(r).width)), srcMax) : 0;
  g.font = fSmall;
  const rowH = small * 1.2;
  const srcH = srcSize * 1.2;
  src.forEach((row, i) => lines.push({ text: row, font: fSrc, x: R, y: B - (src.length - 1 - i) * srcH, align: 'right', baseline: 'bottom', max: srcMax, alpha: 0.6 }));
  const rowTop = B - Math.max(rowH, srcH * src.length);
  const logoH = Math.min(w, h) * 0.0236, logoW = logoH * (600 / 140);
  const logo = a.logo ? { x: L, y: (L + logoW + small * 2 > R - srcW ? rowTop - 0.4 * small : B) - logoH, w: logoW, h: logoH } : null;
  const footTop = Math.min(rowTop, logo?.y ?? rowTop);
  let blockTop = footTop;
  if (a.cartouche) {
    const size = Math.max(small, Math.round(Math.min(w, h) * (18 / 1080))), titleSize = Math.round(size * 1.12), lead = size * 1.32;
    const fLine = `400 ${size}px ${c.mono}`, fTitle = `500 ${titleSize}px ${c.ui}`, room = tall || format === '4x5' ? R - L : Math.min(R - L, w * 0.5);
    const wrap = (text: string, font: string, rows: number) => { g.font = font; return wrapRows(text, room, (s) => g.measureText(s).width, rows); };
    const rowsOut = [...wrap(a.cartouche.title, fTitle, 2).map((text) => ({ text, font: fTitle, lead: titleSize * 1.3, alpha: 0.92 })), ...a.cartouche.lines.flatMap((ln) => wrap(ln, fLine, 2)).map((text) => ({ text, font: fLine, lead, alpha: 0.62 }))];
    let y = footTop - (logo ? 0.9 * small : 0.5 * small);
    for (const r of [...rowsOut].reverse()) { lines.push({ text: r.text, font: r.font, x: L, y, align: 'left', baseline: 'bottom', max: room, alpha: r.alpha }); y -= r.lead; }
    blockTop = y;
    g.font = fSmall;
  }
  const top = Math.min(rowTop, logo?.y ?? rowTop, blockTop) - (tall ? w * 0.03 : h * 0.025);
  // The signature: centred on the frame, as wide as the safe area lets a centred line be.
  const room = 2 * Math.min(cx - L, R - cx);
  const sigSize = Math.round(tall ? w * 0.075 : h * 0.06);
  const under: { text: string; font: string; off: number; size: number; alpha: number }[] = [];
  let sig = [{ text: dayLabel(a.day, a.lang), font: `600 ${sigSize}px ${c.display || c.ui}`, off: 0 }];
  if (a.app) {
    const size = Math.round(tall ? w * 0.052 : h * 0.042), font = `600 ${size}px ${c.display || c.ui}`;
    g.font = font;
    sig = wrapRows(a.app.title, room, (t) => g.measureText(t).width, 2).map((text, i) => ({ text, font, off: i * size * 1.15 }));
    g.font = fSmall;
  }
  if (a.inspired && !a.app) {
    // One line, or the name over what was taken where it is too wide.
    const size = Math.round(tall ? w * 0.04 : h * 0.03), font = `500 ${size}px ${c.display || c.ui}`, off = tall ? w * 0.055 : h * 0.045;
    g.font = font;
    if (g.measureText(a.inspired).width <= room) under.push({ text: a.inspired, font, off, size, alpha: 1 });
    else {
      const [by, ...took] = a.inspired.split(' · '), size2 = Math.round(tall ? w * 0.03 : h * 0.022), font2 = `400 ${size2}px ${c.ui}`;
      const fit = Math.min(size, Math.floor((size * room) / Math.max(1, g.measureText(by).width)));   // a long name smaller, never squeezed
      under.push({ text: by, font: `500 ${fit}px ${c.display || c.ui}`, off, size: fit, alpha: 1 });
      g.font = font2;
      wrapRows(took.join(' · '), room, (t) => g.measureText(t).width, 2).forEach((text, i) => under.push({ text, font: font2, off: off + (tall ? w * 0.04 : h * 0.027) + i * size2 * 1.3, size: size2, alpha: 0.72 }));
    }
    g.font = fSmall;
  }
  const below = sig[sig.length - 1].off;
  const deepest = Math.max(0, ...under.map((x) => below + x.off + x.size * 0.25));
  const sigY = Math.min(tall ? h * 0.7 : h * 0.8, top - deepest);
  for (const r of sig) lines.push({ text: r.text, font: r.font, x: cx, y: sigY + r.off, align: 'center', baseline: 'alphabetic', max: room, alpha: 1 });
  if (a.app) for (const x of under) x.off += below;
  for (const x of under) lines.push({ text: x.text, font: x.font, x: cx, y: sigY + x.off, align: 'center', baseline: 'alphabetic', max: room, alpha: x.alpha });
  // The ring's lowest box above the signature.
  return { lines, logo, ringBottom: (sigY - sigSize * 0.9 - (tall ? w * 0.03 : h * 0.02)) / h };
}

/** The end card's globe disc alone, scaled about its centre (the hand-over in flight: the map's globe the same size),
 *  nothing outside it: the stars behind come from the backdrop at the frame's own scale, never scaled with the zoom. */
function drawHandover(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, a: EndAssets, at: { scale: number; e: number }) {
  const cx = w / 2, cy = h * END_GLOBE_CY, y = h / 2 + (cy - h / 2) * at.e, r = endGlobePx(w, h, format) / 2;
  g.save();
  g.translate(cx, y); g.scale(at.scale, at.scale); g.translate(-cx, -cy);
  g.beginPath(); g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.clip();
  if (a.sky) g.drawImage(a.sky, 0, 0, w, h);
  else if (a.globe) g.drawImage(a.globe, cx - r, cy - r, r * 2, r * 2);
  g.restore();
}

export function drawEndCard(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, t: number, a: EndAssets, c: CardColors, show: EndShow = ALL) {
  const tall = format === '9x16';
  if (show.globe) { drawHandover(g, w, h, format, a, show.globe); return; }
  g.save();
  // The start's sky (NASA's Deep Star Maps) behind it all, as only=map; flat dark only without the scene.
  if (a.sky) g.drawImage(a.sky, 0, 0, w, h);
  else { g.fillStyle = '#03060c'; g.fillRect(0, 0, w, h); }
  const text = endLayout(g, w, h, format, a, c);
  // The start page's flat ring (core/start-ring-layout.ts), no card over another, still; above the signature and the
  // credit lines, which keep inside the safe area. In 9:16 narrower, its boxes left of the platform's buttons (the
  // right 14%), still centred on the globe.
  const cx = w / 2, cy = h * END_GLOBE_CY;
  // No ring in the app's neutral end.
  const boxes = a.app ? [] : endRing(a.day, w, h, format, text.ringBottom, a.clear);
  const globeR = endGlobePx(w, h, format) / 2;
  const draw = (b: Box) => {
    // The ring comes in round the globe from the day's box outwards, each box fading up from a little smaller.
    const near = Math.min(Math.abs(b.day - a.day), DAYS - Math.abs(b.day - a.day)) / (DAYS / 2);
    const come = Math.min(1, Math.max(0, (show.ring - 0.5 * near) / 0.5));
    if (come <= 0) return;
    // A box in the thumbnails' 16:10 frame, centred on its place on the ring.
    const s = 0.85 + 0.15 * come, bw = b.w * s, bh = b.h * s, x = b.x - bw / 2, y = b.y - bh / 2;
    const alpha = (0.75 + 0.25 * ((b.depth + 1) / 2)) * come;
    g.globalAlpha = alpha;
    g.fillStyle = '#0b1220';
    g.fillRect(x, y, bw, bh);
    const img = a.thumbs[b.day - 1];
    // The day's own thumbnail fills its box once the ring is in; the past days' come with their boxes.
    const fill = b.state === 'current' ? show.thumb : 1;
    if (b.state !== 'future' && img && fill > 0) {
      const k = Math.max(bw / img.width, bh / img.height), iw = img.width * k, ih = img.height * k;
      g.save(); g.globalAlpha = alpha * fill; g.beginPath(); g.rect(x, y, bw, bh); g.clip();
      g.drawImage(img, x + (bw - iw) / 2, y + (bh - ih) / 2, iw, ih);
      g.restore();
    }
    g.lineWidth = b.state === 'current' ? Math.max(2, bw * 0.025) : 1;
    g.strokeStyle = b.state === 'current' ? c.accent : b.state === 'past' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)';
    g.strokeRect(x, y, bw, bh);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (b.state === 'future') {
      // The future: its number and its theme, never a picture.
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.font = `600 ${Math.round(bh * 0.36)}px ${c.mono}`;
      g.fillText(String(b.day), b.x, y + bh * 0.38);
      g.font = `400 ${Math.max(8, Math.round(bh * 0.14))}px ${c.ui}`;
      g.fillText(a.themes[b.day - 1] ?? '', b.x, y + bh * 0.76, bw * 0.92);
    } else {
      g.fillStyle = 'rgba(3,6,12,0.7)'; g.fillRect(x, y, bw * 0.22, bh * 0.26);
      g.fillStyle = '#ffffff'; g.font = `600 ${Math.round(bh * 0.18)}px ${c.mono}`;
      g.fillText(String(b.day), x + bw * 0.11, y + bh * 0.13);
    }
    g.globalAlpha = 1;
  };
  // Behind the globe, the globe, then in front of it.
  for (const b of boxes) if (b.depth < 0) draw(b);
  // The globe a little above the ring's centre, so the ring's front passes in front of its lower half: the scene's
  // globe drawn again over the boxes behind it (its disc, the halo's glow stays behind them), else the old disc.
  if (a.sky) { g.save(); g.beginPath(); g.arc(cx, cy, globeR + 1, 0, Math.PI * 2); g.clip(); g.drawImage(a.sky, 0, 0, w, h); g.restore(); }
  else if (a.globe) g.drawImage(a.globe, cx - globeR, cy - globeR, globeR * 2, globeR * 2);
  for (const b of boxes) if (b.depth >= 0) draw(b);
  // The places' names over the ring, as on the start (its labels over the ring's cards), in the same style.
  if (a.labels?.length && (show.labels ?? 1) > 0) { g.save(); g.globalAlpha = show.labels ?? 1; drawLabels(g, w, h, format, a.labels, c); g.restore(); }
  if (a.sky) {
    const top = endTop(g, w, h, format, a.lang, c, a.clear);
    g.save();
    g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#ffffff';
    g.shadowColor = '#03060c';
    g.font = `400 ${top.titleSize}px ${c.mono}`;
    if (!a.app) spaced(g, `${(0.22 * top.titleSize).toFixed(1)}px`, () => { for (const blur of [8, 4]) { g.shadowBlur = blur; g.fillText(SERIES_TITLE, cx, top.titleY); } });
    g.font = `400 ${top.creditSize}px ${c.ui}`;
    g.fillStyle = '#e6edf5'; g.shadowBlur = 4;
    top.lines.forEach((line, i) => g.fillText(line, cx, top.creditY + i * top.lead, top.room));
    g.restore();
  }
  // The communities as faint lines through the boxes of the days that used them, each named once; drawn in over
  // the ending's first second.
  if (a.constellation && !a.app) {
    const k = Math.min(1, t / 1.2) * show.ring;
    const at = new Map(boxes.map((b) => [b.day, b]));
    g.save();
    g.lineWidth = Math.max(1, w * 0.0012);
    a.constellation.lines.forEach((l, i) => {
      const pts = l.days.map((d) => at.get(d)).filter((b): b is Box => !!b);
      if (pts.length < 2) return;
      g.globalAlpha = 0.28 * k; g.strokeStyle = i % 2 ? '#8fb8e0' : '#ff952f';
      g.beginPath(); pts.forEach((b, j) => (j ? g.lineTo(b.x, b.y) : g.moveTo(b.x, b.y))); g.stroke();
      g.globalAlpha = 0.85 * k; g.fillStyle = g.strokeStyle; g.font = `500 ${Math.round(tall ? w * 0.022 : h * 0.016)}px ${c.ui}`; g.textAlign = 'left';
      g.fillText(l.label, pts[0].x + 6, pts[0].y - 6);
    });
    g.restore();
  }
  const k = show.text;
  g.fillStyle = '#ffffff';
  for (const ln of text.lines) {
    g.globalAlpha = ln.alpha * k; g.font = ln.font; g.textAlign = ln.align; g.textBaseline = ln.baseline;
    g.fillText(ln.text, ln.x, ln.y, ln.max);
  }
  if (a.logo && text.logo) { g.globalAlpha = 0.54 * k; g.drawImage(a.logo, text.logo.x, text.logo.y, text.logo.w, text.logo.h); }
  g.globalAlpha = 1;
  g.restore();
}

/** `fn` with the canvas's letter spacing (where the browser has it), the state as it was after. */
function spaced(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, spacing: string, fn: () => void) {
  g.save();
  (g as { letterSpacing?: string }).letterSpacing = spacing;
  fn();
  g.restore();
}

/** The start's city labels (globe-start/start-globe.css .sg-city-label), drawn: near white, a dark halo, one line beside
 *  the dot with a soft warm glow round it, on the dot's left where the right has no room. 16 px at 1080 p, in proportion. */
export function drawLabels(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, labels: EndLabel[], c: Pick<CardColors, 'ui'>) {
  const size = Math.max(12, Math.round(format === '9x16' ? w * 0.024 : h * 0.0148)), k = size / 16;
  g.save();
  g.font = `500 ${size}px ${c.ui}`;
  g.textBaseline = 'middle';
  for (const l of labels) {
    // The glow: the CSS box-shadow (0 0 6px) round a 10 px ring centred on the dot.
    const glow = g.createRadialGradient(l.x, l.y, 5 * k, l.x, l.y, 11 * k);
    glow.addColorStop(0, 'rgba(255,106,0,0.55)'); glow.addColorStop(1, 'rgba(255,106,0,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(l.x, l.y, 11 * k, 0, Math.PI * 2); g.arc(l.x, l.y, 5 * k, 0, Math.PI * 2, true); g.fill();
    let width = 0;
    spaced(g, `${(0.08 * size).toFixed(1)}px`, () => { width = g.measureText(l.name).width; });
    const left = l.x + 10 * k + width > w - 8 * k;
    g.textAlign = left ? 'right' : 'left';
    const x = left ? l.x - 10 * k : l.x + 10 * k;
    g.fillStyle = '#f2f6fb'; g.shadowColor = '#03060c';
    spaced(g, `${(0.08 * size).toFixed(1)}px`, () => { for (const blur of [6, 3, 2]) { g.shadowBlur = blur * k; g.fillText(l.name, x, l.y); } });
    g.shadowBlur = 0;
  }
  g.restore();
}

