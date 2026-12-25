// The honest caption of the hex board, on screen in the app (the board's table caption, read by screen readers too),
// never in the clip (three text zones: the clip says the grid band in its own line,
// {park-access.mislabelled_shift_pts}). Written by core/maup-caption.ts from the sensitivity table the pipeline step
// `park-access` carries in the manifest (stats.sensitivity, the same shape as the verify script's JSON), plus the
// board's note on what is drawn. Null over wrong: no table, no MAUP sentence. Pure, with one small store the map fills
// and the module reads.
import { boardCaption, HEX_BOARD, type HexBoardLook } from './hex-board';
import { sizesFromJson } from './maup-caption';
import type { Lang } from './types';

export type Day20Caption = Record<Lang, { maup: string | null; note: string }>;

/** The caption in both languages from the `park-access` entry's stats (null when the entry is missing). */
export function day20Caption(stats: Record<string, unknown> | null | undefined, look: Pick<HexBoardLook, 'heightMode' | 'exaggeration' | 'pieces'> = HEX_BOARD): Day20Caption | null {
  if (!stats) return null;
  const sizes = sizesFromJson(stats.sensitivity ?? null);
  return { en: boardCaption(sizes, look, 'en'), ro: boardCaption(sizes, look, 'ro') };
}

/** The caption as one text for a table caption: the MAUP sentence (when the table is complete), then the note. */
export const captionText = (c: Day20Caption | null, lang: Lang): string | null => (c ? [c[lang].maup, c[lang].note].filter(Boolean).join(' ') : null);

let current: Day20Caption | null = null;
export const setDay20Caption = (c: Day20Caption | null) => { current = c; };
export const day20CaptionNow = () => current;
