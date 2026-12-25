// A story opts in with `card.silhouette` (off by default: every other day is unchanged).
//
// Where it stands in the clip: BEFORE the fly-out, over the last seconds of the last step. It has
// faded out whole by the clip's last frame, so the ending is exactly what every clip has: the fly-out from the last
// step's view to the globe and the hand-over to the end card, whose check (ui/clip-overlay/prepare-clip-end.ts)
// compares the composed frame with the end card's sky along the row through the globe. A card still on the frame
// then would be read as a difference from that sky; a card that is gone before the ending starts cannot be.
// Pure: the timing, the silhouette's path, the credits' lines, the layout. ui/end-silhouette-draw.ts draws it.
import { safeInsets, type Format } from './series-cards';
import { shortOf } from './clip-credits';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Lang, Place } from './types';

export interface SilhouetteOpts {
  /** Which series of the manifest's `silhouette` entry: the height along the west-east line through the centre, or
   *  the skyline (the highest cell of each north-south column of the place's box). */
  of: 'line' | 'skyline';
  /** Seconds the card stands at the end of the last step, its fades included. */
  seconds: number;
  fadeIn: number;
  fadeOut: number;
  /** The card's own title (the story's by default) and its subtitle ({layer.stat} placeholders filled from the
   *  manifest; hidden when one cannot be read). */
  title?: Record<Lang, string>;
  sub?: Record<Lang, string>;
}
export const SILHOUETTE: SilhouetteOpts = { of: 'line', seconds: 5, fadeIn: 0.8, fadeOut: 0.6 };

/** The story's silhouette card: `card.silhouette: true` or its own values over the defaults; null when it has not
 *  asked for one. */
export function silhouetteOf(story: { card?: { silhouette?: boolean | Partial<SilhouetteOpts> } }): SilhouetteOpts | null {
  const s = story.card?.silhouette;
  if (!s) return null;
  return s === true ? { ...SILHOUETTE } : { ...SILHOUETTE, ...s };
}

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** The card's opacity at `time` seconds into a clip `total` long: in over `fadeIn` from `total - seconds`, whole, out
 *  over `fadeOut`, gone at `total` and after it (the ending never sees it). Reduced motion: no fades, whole in its
 *  window. A clip shorter than the card: the card takes the clip's length. */
export function silhouetteAlpha(time: number, total: number, o: Pick<SilhouetteOpts, 'seconds' | 'fadeIn' | 'fadeOut'>, reduced = false): number {
  const from = Math.max(0, total - o.seconds);
  if (!(time >= from) || time >= total) return 0;
  if (reduced) return 1;
  const up = o.fadeIn > 0 ? smooth((time - from) / o.fadeIn) : 1;
  const down = o.fadeOut > 0 ? smooth((total - time) / o.fadeOut) : 1;
  return Math.min(up, down);
}

export interface SilhouetteData { heights: (number | null)[]; km: number | null; min: number | null; max: number | null }

/** The heights from the manifest's `silhouette` entry (pipeline step `silhouette`): the series asked, its length in
 *  km and its lowest and highest height; null without at least two heights (no silhouette is drawn: null over wrong). */
export function silhouetteData(manifest: Manifest | null | undefined, of: SilhouetteOpts['of']): SilhouetteData | null {
  const entry = manifest?.silhouette;
  const series = entry?.series?.find((s) => s.id === of) as { values?: (number | null)[] } | undefined;
  const heights = (series?.values ?? []).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
  const have = heights.filter((v): v is number => v !== null);
  if (have.length < 2) return null;
  const km = entry?.stats?.km;
  return { heights, km: typeof km === 'number' && Number.isFinite(km) ? km : null, min: Math.min(...have), max: Math.max(...have) };
}

export type Pt = [number, number];
/** The silhouette as runs of points across the frame: x from 0 to `w` (edge to edge), the highest height at `top`,
 *  the lowest at `bottom`; a missing height breaks the line (a gap, never a guessed height). A flat series runs along
 *  the band's middle. */
export function silhouettePath(heights: (number | null)[], w: number, top: number, bottom: number): Pt[][] {
  const have = heights.filter((v): v is number => v !== null);
  if (have.length < 2 || heights.length < 2) return [];
  const lo = Math.min(...have), hi = Math.max(...have), span = hi - lo;
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  heights.forEach((v, i) => {
    if (v === null) { if (run.length > 1) runs.push(run); run = []; return; }
    const x = (i / (heights.length - 1)) * w;
    run.push([x, span > 0 ? bottom - ((v - lo) / span) * (bottom - top) : (top + bottom) / 2]);
  });
  if (run.length > 1) runs.push(run);
  return runs;
}

/** The day's credits as few lines: two or more of the day's credits that name the same `provider` become one line, the
 *  place's `creditProviders` line for it with their `part`s in place of {parts} (in the order the place declares them),
 *  where the first of them stood; every other credit keeps its on-screen form. Each line once. The texts are the
 *  place's own: nothing is typed here. */
export function mergedCreditLines(keys: string[], place: Pick<Place, 'credits' | 'creditProviders'>, lang: Lang = 'en'): string[] {
  const byProvider = new Map<string, string[]>();
  for (const k of keys) { const p = place.credits[k]?.provider; if (p && place.creditProviders?.[p]) byProvider.set(p, [...(byProvider.get(p) ?? []), k]); }
  // inside a provider's line the datasets stand in the order the place declares them (the DEM before what is derived from it)
  const declared = Object.keys(place.credits);
  for (const g of byProvider.values()) g.sort((a, b) => declared.indexOf(a) - declared.indexOf(b));
  const out: string[] = [], done = new Set<string>();
  for (const k of keys) {
    const c = place.credits[k];
    if (!c) continue;
    const group = c.provider ? byProvider.get(c.provider) : undefined;
    let line: string | undefined;
    if (group && group.length > 1) {
      if (done.has(c.provider!)) continue;
      done.add(c.provider!);
      const parts = [...new Set(group.map((g) => { const cr = place.credits[g], part = cr.part; return (typeof part === 'string' ? part : part?.[lang]) ?? shortOf(cr, lang) ?? ''; }).filter(Boolean))];
      line = place.creditProviders![c.provider!][lang].replace('{parts}', parts.join(', '));
    } else line = shortOf(c, lang);
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

/** The card's credit keys: the day's (dayCreditKeys: the basemap last), and the silhouette's own source (the place's
 *  `silhouette` source, the DEM) before the basemap when the card draws a silhouette. Each once. */
export function silhouetteCreditKeys(dayKeys: string[], place: Pick<Place, 'sources' | 'credits'>, drawsSilhouette: boolean): string[] {
  const own = drawsSilhouette ? place.sources.silhouette?.credit : undefined;
  if (!own || !place.credits[own] || dayKeys.includes(own)) return dayKeys;
  const last = dayKeys[dayKeys.length - 1];
  return last === 'osm' ? [...dayKeys.slice(0, -1), own, last] : [...dayKeys, own];
}

/** The small line under the silhouette saying what it is, from the manifest's figures (each hidden when missing):
 *  which line, its length, its lowest and highest height, and that the heights are stretched. */
export function silhouetteCaption(lang: Lang, of: SilhouetteOpts['of'], d: Pick<SilhouetteData, 'km' | 'min' | 'max'>): string {
  const n = (v: number, digits = 0) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: digits }).format(v);
  const what = of === 'skyline'
    ? (lang === 'ro' ? 'Cel mai înalt teren de la vest la est' : 'The highest ground from west to east')
    : (lang === 'ro' ? 'Terenul pe linia vest-est prin centru' : 'The terrain along the west-east line through the centre');
  const parts = [what];
  if (d.km !== null) parts.push(`${n(d.km, 1)} km`);
  if (d.min !== null && d.max !== null) parts.push(lang === 'ro' ? `de la ${n(d.min)} la ${n(d.max)} m` : `${n(d.min)} to ${n(d.max)} m`);
  parts.push(lang === 'ro' ? 'înălțimile exagerate' : 'heights exaggerated');
  return parts.join(', ');
}

/** The card's colours: the sky behind the title, the ground under the silhouette, the ridge line, the texts. Every
 *  text is at least 4.5:1 on what it stands on (the test checks it). */
export const SILHOUETTE_COLORS = { sky: '#060a11', ground: '#0f1722', ridge: '#dbe9f7', title: '#ffffff', sub: '#c8d5e3', caption: '#9fb0c2', credit: '#b4c2d1' } as const;

export type Measure = (text: string, font: string) => number;
export interface SilhouetteLine { text: string; font: string; size: number; x: number; /** The line's top. */ y: number; /** Its box height (the line height). */ h: number; max: number; align: 'center'; color: string; /** What it stands on. */ on: 'sky' | 'ground'; role: 'title' | 'sub' | 'caption' | 'credit' }
export interface SilhouetteLayout { lines: SilhouetteLine[]; /** The silhouette's band (the highest height at `top`). */ band: { top: number; bottom: number }; path: Pt[][]; /** The content's box: nothing of the card's text is outside it. */ box: { left: number; right: number; top: number; bottom: number } }

function wrap(text: string, font: string, max: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, font) > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export interface SilhouetteContent { title: string; sub?: string | null; caption?: string | null; credits: string[]; heights: (number | null)[] }

/** The card laid out in a frame `w` by `h`: the title and the subtitle on the sky, the silhouette's band under them,
 *  its caption and the credits on the ground, all inside the safe area and above `foot` (the top of the clip's brand /
 *  source row, ui/clip-layout.ts sourceRow().above: nothing of the card shares that row). The block is centred
 *  between the safe top and the foot; when it does not fit, the title and the subtitle shrink (never under the
 *  smallest readable size) and the band takes what is left. Without heights there is no path and no caption. */
export function silhouetteLayout(measure: Measure, w: number, h: number, format: Format, c: SilhouetteContent, foot: number, fonts: { ui: string; mono: string; display?: string }, captions = false): SilhouetteLayout {
  const s = safeInsets(format, captions), L = s.left * w, R = w - s.right * w, T = s.top * h, B = Math.min(foot, h - s.bottom * h);
  const cx = (L + R) / 2, maxW = R - L, tall = format === '9x16', wide = format === '16x9';
  const minPx = (14 * Math.min(w, h)) / 1080;
  const small = Math.max(minPx, Math.round(tall ? w * 0.0215 : wide ? h * 0.0165 : w * 0.0185));
  const gap = (tall ? 0.022 : 0.032) * h;
  const fCredit = `400 ${small}px ${fonts.mono}`, lhSmall = small * 1.4;
  const credits = c.credits.flatMap((line) => wrap(line, fCredit, maxW, measure));
  const hasPath = c.heights.filter((v) => v !== null).length > 1;
  const caption = hasPath && c.caption ? wrap(c.caption, fCredit, maxW, measure) : [];
  const below = (caption.length ? gap * 0.6 + caption.length * lhSmall : 0) + (credits.length ? gap + credits.length * lhSmall : 0);
  const bandMin = hasPath ? 0.07 * h : 0, bandMax = hasPath ? (tall ? 0.16 : 0.22) * h : 0;
  let titleSize = Math.round(tall ? w * 0.07 : wide ? h * 0.062 : w * 0.058), title: string[] = [], sub: string[] = [], subSize = 0, textH = 0;
  const fit = () => {
    subSize = Math.max(minPx, Math.round(titleSize * 0.44));
    title = wrap(c.title, `600 ${titleSize}px ${fonts.display || fonts.ui}`, maxW, measure);
    sub = c.sub ? wrap(c.sub, `400 ${subSize}px ${fonts.ui}`, maxW, measure) : [];
    textH = title.length * titleSize * 1.14 + (sub.length ? titleSize * 0.4 + sub.length * subSize * 1.36 : 0);
    return B - T - textH - below - (hasPath ? gap : 0);
  };
  let room = fit();
  for (let i = 0; i < 12 && room < bandMin && titleSize > minPx * 1.6; i++) { titleSize = Math.max(Math.round(minPx * 1.6), Math.round(titleSize * 0.9)); room = fit(); }
  const bandH = hasPath ? Math.max(0, Math.min(bandMax, room)) : 0;
  const total = textH + (hasPath ? gap + bandH : 0) + below;
  let y = Math.max(T, T + (B - T - total) / 2);
  const lines: SilhouetteLine[] = [];
  const C = SILHOUETTE_COLORS;
  const push = (rows: string[], font: string, size: number, lh: number, color: string, on: 'sky' | 'ground', role: SilhouetteLine['role']) => {
    for (const text of rows) { lines.push({ text, font, size, x: cx, y, h: lh, max: maxW, align: 'center', color, on, role }); y += lh; }
  };
  push(title, `600 ${titleSize}px ${fonts.display || fonts.ui}`, titleSize, titleSize * 1.14, C.title, 'sky', 'title');
  if (sub.length) { y += titleSize * 0.4; push(sub, `400 ${subSize}px ${fonts.ui}`, subSize, subSize * 1.36, C.sub, 'sky', 'sub'); }
  const band = { top: y + (hasPath ? gap : 0), bottom: y + (hasPath ? gap + bandH : 0) };
  y = band.bottom;
  if (caption.length) { y += gap * 0.6; push(caption, fCredit, small, lhSmall, C.caption, 'ground', 'caption'); }
  if (credits.length) { y += gap; push(credits, fCredit, small, lhSmall, C.credit, 'ground', 'credit'); }
  return { lines, band, path: hasPath && bandH > 0 ? silhouettePath(c.heights, w, band.top, band.bottom) : [], box: { left: L, right: R, top: T, bottom: B } };
}
