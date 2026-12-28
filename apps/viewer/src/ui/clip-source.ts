// The clip's source line by the moment (core/clip-credits.ts) with the app's places and modules, and the rows it takes
// at the foot of the frame: as many as the clip's longest line needs (each row no wider than the row), the same for the
// whole clip so the cards above it keep still. Loaded with the export and the Play preview, never by the entry.
import { places } from '../core/config';
import { MAP_CREDIT_ON_VIDEO, compactOf, creditKeysAt, creditLine, shortOf, withMapCredit } from '../core/clip-credits';
import { stepAt } from '../core/video-timeline';
import { modules } from '../core/modules';
import type { Format } from '../core/series-cards';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { frameRules } from '../core/frame-rules';
import { clipSettingsOf, setSourcePlural, fitSourceLine, setSourceScale, sourceRow, sourceRows, unitOf } from './clip-layout';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** "Source" in the line's language, as draw-cards writes it. */
export const SOURCE_LABEL: Record<Lang, string> = { ro: 'Sursa', en: 'Source' };

const lines = new WeakMap<Story, Map<string, string | null>>();
const shortLines = new WeakMap<Story, Record<Lang, string>>();
/** The line of the frame `time` seconds into `clip` (`chartOn`: its step's chart is on screen); null where the place is
 *  not known (the line then stays the story's own). Made once per step and state. */
export function sourceAt(clip: Story, time: number, chartOn: boolean, lang: Lang = 'en'): string | null {
  const place = places[clip.place];
  if (!place) return null;
  // A step's own short source line (the template's short form) when its full one would not hold two rows in one size
  // (the street: buildings, heights, roads, traffic, stars)
  { const own = (clip.steps[stepAt(clip, time).i] as { sourceShort?: Record<Lang, string> } | undefined)?.sourceShort?.[lang]; if (own) return own; }
  // One short credit for the whole clip, "Data: " and the bare names of every source the clip credits (the place's
  // `name`), in the order they first show
  if ((clip.clip as { creditShort?: boolean } | undefined)?.creditShort) {
    let memo0 = shortLines.get(clip);
    if (!memo0) {
      const names: string[] = []; let t = 0;
      for (const st of clip.steps) { for (const tt of [t, t + st.duration - 0.001]) for (const k of creditKeysAt(clip, clip, tt, place, (id) => modules[id]?.credits(place) ?? [], !!st.chart)) { const n = place.credits[k]?.name; if (n && !names.includes(n)) names.push(n); } t += st.duration; }
      memo0 = { en: names.length ? `Data: ${names.join(', ')}` : '', ro: names.length ? `Date: ${names.join(', ')}` : '' };
      shortLines.set(clip, memo0);
    }
    return memo0[lang] ? (MAP_CREDIT_ON_VIDEO ? withMapCredit(memo0[lang], lang) : memo0[lang]) : null;
  }
  const keys = creditKeysAt(clip, clip, time, place, (id) => modules[id]?.credits(place) ?? [], chartOn);
  let memo = lines.get(clip);
  if (!memo) { memo = new Map(); lines.set(clip, memo); }
  const k = `${lang}|${keys.join('|')}`;
  if (!memo.has(k)) { const line = creditLine(keys, place, lang); memo.set(k, line && MAP_CREDIT_ON_VIDEO ? withMapCredit(line, lang) : line); }
  return memo.get(k) ?? null;
}

/** The clip's verified compact credits, where the story turns them on (`clip.creditCompact`): a credit's on-screen
 *  form (shortOf) to its compact form (compactOf), for the source row only, used by fitSourceLine where the line does
 *  not fit its two rows. None (the default): the line is shortened as before. */
const compacts = new WeakMap<object, Partial<Record<Lang, Map<string, string>>>>();
export function compactFor(clip: Story, lang: Lang): ((credit: string) => string | undefined) | undefined {
  if (!(clip.clip as { creditCompact?: boolean } | undefined)?.creditCompact) return undefined;
  const place = places[clip.place];
  if (!place) return undefined;
  let byLang = compacts.get(place);
  if (!byLang) { byLang = {}; compacts.set(place, byLang); }
  let map = byLang[lang];
  if (!map) {
    map = new Map();
    for (const c of Object.values(place.credits)) { const on = shortOf(c, lang), small = compactOf(c, lang); if (on && small && small !== on) map.set(on, small); }
    byLang[lang] = map;
  }
  const m = map;
  return (credit) => m.get(credit);
}

/** The source line of every step of the clip, at its start and its end (the chart on where the step has one), as the
 *  frame draws it (fitted, cut into rows of `max` px): the longest of each step. */
export function creditLineRows(g: Ctx, clip: Story, lang: Lang, w: number, h: number, format: Format, mono: string, captions = false, brandW = 0): { step: number; rows: number; text: string }[] {
  setSourceScale((clip.clip as { creditScale?: number } | undefined)?.creditScale); setSourcePlural(frameRules(clip).sourcePlural);   // Measured at the type the frame will draw
  const foot = sourceRow(w, h, format, captions);
  g.font = `400 ${foot.size}px ${mono}`;
  // Its centred box on the tall formats takes at most 90 % of the width (draw-clip-frame.ts), so the rows are counted
  // at that width
  const centred = (clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918' && format !== '16x9';
  const max = (centred ? Math.min(foot.R - foot.L - brandW, (foot.R - foot.L) * 0.9) : foot.R - foot.L - brandW) - 2.4 * unitOf(h, format);
  const widthOf = (s: string) => g.measureText(s).width, compact = compactFor(clip, lang);
  const out: { step: number; rows: number; text: string }[] = [];
  let at = 0;
  clip.steps.forEach((st, i) => {
    let best = { step: i + 1, rows: 0, text: '' };
    for (const t of [at, at + st.duration - 0.001]) {
      const text = sourceAt(clip, t, !!st.chart, lang);
      if (!text) continue;
      const fitted = fitSourceLine(SOURCE_LABEL[lang], text, max, widthOf, 2, compact);
      const rows = sourceRows(fitted, max, widthOf).length;
      if (rows > best.rows) best = { step: i + 1, rows, text: fitted };
    }
    out.push(best);
    at += st.duration;
  });
  return out;
}

/** The rows the clip's source line takes at most (1 or more): every step at its start and at its end, the chart on
 *  where the step has one, measured on `g` in the source row's font. */
export function clipSourceRows(g: Ctx, clip: Story, lang: Lang, w: number, h: number, format: Format, mono: string, captions = false, brandW = 0): number {
  const rows = Math.max(1, ...creditLineRows(g, clip, lang, w, h, format, mono, captions, brandW).map((r) => r.rows));
  // 18:54: a fixed short source line keeps its two centered rows
  if (clipSettingsOf(clip.clip as { sourceCenter?: boolean } | undefined).sourceCenter) return 2;
  return rows;
}
