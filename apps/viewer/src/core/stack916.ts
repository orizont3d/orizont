// The split 9:16 export: a tall frame with the map as a full-width 16:9 band near the top and a panel under it: the
// series label "Day N/30", the day's number, and the hook read out word by word with the current word in the theme's
// accent (the subtitle rhythm of short videos), the source at the foot. Pure layout and timing here; the drawing is
// ui/draw-stack.ts.

export interface StackLook { enabled: boolean; /** Words a second for the subtitle. */ wordsPerSecond: number; /** The map band's top, share of the height. */ mapTop: number }
export const STACK: StackLook = { enabled: false, wordsPerSecond: 2.6, mapTop: 0.12 };

export interface Rect { x: number; y: number; w: number; h: number }

/** The map band (16:9, full width) and the panel under it, in a w x h frame. */
export function stackLayout(w: number, h: number, look: StackLook): { map: Rect; panel: Rect; label: Rect } {
  const mapH = Math.round((w * 9) / 16);
  const top = Math.round(h * look.mapTop);
  return {
    label: { x: 0, y: 0, w, h: top },
    map: { x: 0, y: top, w, h: mapH },
    panel: { x: 0, y: top + mapH, w, h: h - top - mapH },
  };
}

/** The subtitle at `t` seconds: the words said so far (a window of the last `keep`), and which of them is being said. */
export function subtitleAt(text: string, t: number, look: StackLook, keep = 6): { words: string[]; current: number } {
  const all = text.split(/\s+/).filter(Boolean);
  if (!all.length || t < 0) return { words: [], current: -1 };
  const said = Math.min(all.length, Math.floor(t * look.wordsPerSecond) + 1);
  const from = Math.max(0, said - keep);
  return { words: all.slice(from, said), current: said - 1 - from };
}

export const dayLabel = (day: number, lang: 'ro' | 'en') => (lang === 'ro' ? `Ziua ${day}/30` : `Day ${day}/30`);
/** The story's number in the stories list, the same day as its Video's title (`dayLabel`), two digits. */
export const dayNumber = (day: number): string => String(day).padStart(2, '0');
