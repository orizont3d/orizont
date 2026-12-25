// The frame Play shows the clip in: 16:9 (the default), 9:16 or 4:5, as the export makes them
// (core/series-cards.ts formats). Remembered in the link as `frame=9x16`; a phone held upright starts in 9:16. In 9:16
// and 4:5 the map itself is resized to the frame, centred at the largest size the window holds, so the camera frames
// what the export's will (ui/ClipPreview.tsx). Pure: the window's size and the link in, the frame out.
import { frameRect, type Format } from './series-cards';
import { exportSizeOf } from './video-timeline/cut-story';

/** 1:1 too, from the link only (the square cover, `npm run thumbs -- --covers`); the frame switch keeps three. */
export type PlayFrame = Extract<Format, '16x9' | '9x16' | '4x5' | '1x1'>;
export const PLAY_FRAMES: PlayFrame[] = ['16x9', '9x16', '4x5'];
/** The export's frame width in pixels for each format (core/video-timeline.ts EXPORT_SIZE, the 1080p sizes). */
const EXPORT_W: Record<PlayFrame, number> = { '16x9': 1920, '9x16': 1080, '4x5': 1080, '1x1': 1080 };

export const parsePlayFrame = (s: string | null | undefined): PlayFrame | null => (s === '16x9' || s === '9x16' || s === '4x5' || s === '1x1' ? s : null);

/** A phone held upright (a portrait window under 600 px wide) starts in 9:16; every other window in 16:9. */
export const defaultPlayFrame = (w: number, h: number): PlayFrame => (w < h && w < 600 ? '9x16' : '16x9');

/** The frame a link asks for, else the window's default. */
export const playFrameOf = (search: string, w: number, h: number): PlayFrame => parsePlayFrame(new URLSearchParams(search).get('frame')) ?? defaultPlayFrame(w, h);

/** The link with the frame in it: `frame=` unless it is this window's default (a phone keeps `frame=16x9`). */
export function withPlayFrame(search: string, frame: PlayFrame, w: number, h: number): string {
  const q = new URLSearchParams(search);
  if (frame === defaultPlayFrame(w, h)) q.delete('frame'); else q.set('frame', frame);
  const s = q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/');
  return s ? `?${s}` : '';
}

/** Where the frame sits in a window of w x h CSS pixels (the largest rectangle of its aspect, centred) and the zoom to
 *  add to the clip's camera there so it shows the export's ground (a pixel is worth 2^zoom: log2 of the frame's width
 *  over the export's). */
export function playFrameRect(w: number, h: number, frame: PlayFrame) {
  const r = frameRect(w, h, frame);
  return { ...r, zoom: Math.log2(r.w / EXPORT_W[frame]) };
}

/** The export's frame in CSS pixels for a format and a cut, as
 *  `npm run clips` / the pack makes it: the whole 16:9 clip (full, YouTube, Bluesky) at 2560 x 1440 (`--big`), X and the short
 *  Mastodon clip (the TikTok cut in 16:9) at 1920 x 1080, 4:5 at 1080 x 1350, 9:16 at 1080 x 1920. Play draws its map and its
 *  overlay at this size and scales the whole frame into the window (no zoom offset), so the radii, the line widths, the tiles
 *  and the labels' avoidance are the export's. */
export function exportFrameOf(frame: PlayFrame, cut: 'full' | 'x' | 'tiktok' | 'linkedin' | 'instagram' | 'youtube' = 'full'): [number, number] {
  // From the export's own table (core/video-timeline/cut-story.ts): the 16:9 whole clip big, the rest at 1080p
  return exportSizeOf(frame, frame === '16x9' && cut === 'full');
}

/** The frame in the window: where the export's frame sits (centred, as large as the window holds) and the scale of its CSS
 *  pixels on screen. `w`, `h` are the export's (the drawing's) size. */
export function playExportRect(winW: number, winH: number, frame: PlayFrame, cut: Parameters<typeof exportFrameOf>[1] = 'full') {
  const r = frameRect(winW, winH, frame), [w, h] = exportFrameOf(frame, cut);
  return { x: r.x, y: r.y, w, h, scale: Math.min(r.w / w, r.h / h), zoom: 0 };
}

/** The Video bar's box, centred on the window with equal margins, as wide as the frame on screen less 16 px a side (at
 *  least 560 px where the window has them), never wider than the window less 16 px a side; under the frame where 60 px
 *  are free, else over the frame's top. Its controls wrap (clip-preview.css). */
export function playBarRect(winW: number, winH: number, f: ReturnType<typeof playExportRect>) {
  const margin = 16, room = Math.max(0, winW - 2 * margin), fw = f.w * f.scale, fh = f.h * f.scale;
  const width = Math.round(Math.min(room, Math.max(fw - 2 * margin, Math.min(560, room))));
  const left = Math.round((winW - width) / 2);
  const below = f.y + fh;
  return { left, width, top: Math.round(winH - below >= 60 ? below + 8 : f.y + 8) };
}
