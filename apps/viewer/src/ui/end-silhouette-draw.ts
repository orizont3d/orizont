// The end card on the terrain's silhouette, drawn on the clip's canvas (Play and the export alike) over the last
// seconds of the last step and gone before the fly-out starts (core/end-silhouette.ts says why). Its texts are the
// story's and the place's: the credits are the day's credit keys (dayCreditKeys) merged per provider
// (mergedCreditLines), never typed here. The clip's brand mark stays in its row, in the light ink.
import { dayCreditKeys } from '../core/clip-credits';
import { places } from '../core/config';
import { SILHOUETTE_COLORS, mergedCreditLines, silhouetteAlpha, silhouetteCreditKeys, silhouetteCaption, silhouetteData, silhouetteLayout, silhouetteOf, type SilhouetteLayout } from '../core/end-silhouette';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { modules } from '../core/modules';
import type { Format } from '../core/series-cards';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { brandBox, brandsDay, sourceRow } from './clip-layout';
import { drawBrand } from './clip-overlay/brand';
import type { CardColors } from './draw-cards';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The story's silhouette card for a clip, or null when the story has not asked for one. Made once per clip; the
 *  layout once per frame size. `draw` does nothing outside the card's window. */
export function prepareSilhouetteCard(story: Story, clip: Story, manifest: Manifest | null, lang: Lang) {
  const opts = silhouetteOf(story);
  if (!opts) return null;
  const place = places[story.place];
  const data = silhouetteData(manifest, opts.of);
  const credits = place ? mergedCreditLines(silhouetteCreditKeys(dayCreditKeys(story, clip, place, (id) => modules[id]?.credits(place) ?? []), place, !!data), place, lang) : [];
  const title = opts.title?.[lang] ?? story.title[lang];
  // a subtitle with a figure that cannot be read is not shown (null over wrong)
  const rawSub = opts.sub?.[lang], filled = rawSub ? fillNumbers(rawSub, manifest, lang, null) : null;
  const sub = filled && !/\{[\w-]+\.[\w-]+/.test(filled) ? filled : null;
  const caption = data ? silhouetteCaption(lang, opts.of, data) : null;
  let memo: { key: string; lay: SilhouetteLayout } | null = null;
  return {
    opts,
    /** The card's opacity at the clip's `time` (0 outside its window, and from the clip's end on). */
    alpha: (time: number, total: number, reduced = false) => silhouetteAlpha(time, total, opts, reduced),
    draw: (g: Ctx, w: number, h: number, format: Format, time: number, total: number, colors: Pick<CardColors, 'ui' | 'mono' | 'display'>, o: { reduced?: boolean; captions?: boolean; rows?: number } = {}) => {
      const a = silhouetteAlpha(time, total, opts, o.reduced);
      if (a <= 0) return;
      const key = `${w}|${h}|${format}|${!!o.captions}|${o.rows ?? 1}`;
      if (!memo || memo.key !== key) {
        const measure = (text: string, font: string) => { g.font = font; return g.measureText(text).width; };
        memo = { key, lay: silhouetteLayout(measure, w, h, format, { title, sub, caption, credits, heights: data?.heights ?? [] }, sourceRow(w, h, format, o.captions, o.rows).above, colors, o.captions) };
      }
      const lay = memo.lay, C = SILHOUETTE_COLORS;
      g.save();
      g.globalAlpha = a;
      g.fillStyle = C.sky; g.fillRect(0, 0, w, h);
      // the ground: under the band everywhere, and under each run of the silhouette up to its line
      g.fillStyle = C.ground; g.fillRect(0, lay.band.bottom, w, h - lay.band.bottom);
      for (const run of lay.path) {
        g.beginPath(); g.moveTo(run[0][0], lay.band.bottom);
        for (const p of run) g.lineTo(p[0], p[1]);
        g.lineTo(run[run.length - 1][0], lay.band.bottom); g.closePath(); g.fill();
      }
      g.strokeStyle = C.ridge; g.lineWidth = Math.max(1.5, Math.min(w, h) * 0.0022); g.lineJoin = 'round'; g.lineCap = 'round';
      for (const run of lay.path) { g.beginPath(); run.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (const ln of lay.lines) { g.font = ln.font; g.fillStyle = ln.color; g.fillText(ln.text, ln.x, ln.y + (ln.h - ln.size) / 2, ln.max); }
      g.restore();
      // the clip's mark in its own row, light on the dark ground (drawn at the card's opacity)
      if (brandsDay(story.day)) drawBrand(g, brandBox(w, h, format, o.captions, o.rows), { mono: colors.mono, bg: C.ground }, a);
    },
  };
}
export type SilhouetteCard = NonNullable<ReturnType<typeof prepareSilhouetteCard>>;
