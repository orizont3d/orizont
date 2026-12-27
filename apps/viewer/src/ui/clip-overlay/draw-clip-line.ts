import { CASLON } from './frame-geo';
import { motionKitOf } from '../../core/motion-kit/options';
import { setTextMotion } from '../motion-text-draw';
import { type ClipFrame } from './record-cards';
import { chapterSettings, kickerAt } from '../../core/chapter-kicker';
import { isShort, lineAt, lineSlots, type LineSlot } from '../../core/short-lines';
import { type CardKind, type Format } from '../../core/series-cards';
import { type Story } from '../../core/stories';
import { type Ctx } from './step-at-time';
import { type StepCards } from '../clip-card';
import { fillMarked, fillNumbers } from '@orizont3d/data/manifest';
import { drawShortLine } from '../clip-short';
import type { Lang } from '../../core/types';
import { lineFocus } from '../text-focus';
import { setBrandClear, setLineAge, setLineScale, lineScaleOf } from '../clip-short';
import { landedAt } from './art-globe-draw';
import { drawLakeCaption } from '../lake-caption';
import { frameRules } from '../../core/frame-rules';
import { clipSettingsOf } from '../clip-layout';
import { chapterColors, isBistro } from './bistro';

export function drawnLineScale(clip: Pick<Story, 'clip'>): [number | undefined, number | undefined] {
  if (!frameRules(clip).lineTall) return [(clip.clip as { lineScale?: number } | undefined)?.lineScale, undefined];
  const cc = clipSettingsOf(clip.clip as Record<string, never> | undefined) as { lineScale?: number; lineScaleTall?: number };
  return [cc.lineScale, cc.lineScaleTall];
}

/** The clip speaks in short lines (core/short-lines.ts): its story asks for it and the step's words are drawn (the
 *  card's place: not the clean variant, the old subtitle, the split 9:16 or a drive). */
export const speaksShort = (f: Pick<ClipFrame, 'story' | 'stepCards'>) => isShort(f.story) && !!f.stepCards;
/** The cards a clip in short lines leaves out: its numbers are said by its lines, one idea at a time. */
export const NOT_SHORT: CardKind[] = ['title', 'hook', 'credit', 'stamp', 'number', 'compare', 'fact', 'conclusion'];

const slotsMemo = new WeakMap<Story, LineSlot[]>();
const slotsOf = (clip: Story) => { let v = slotsMemo.get(clip); if (!v) { v = lineSlots(clip); slotsMemo.set(clip, v); } return v; };

/** The short line at the clip's `time` (or `ending` seconds into its ending, the last line riding the fly-out until the
 *  step's cards go, `leaveBy`), drawn small and low; in 9:16 and 4:5 at the top of the step cards' zone.
 *  `dim`: how much of it shows (big words that cannot fit under it take its place). */
export function drawClipLine(g: Ctx, w: number, h: number, format: Format, f: Pick<ClipFrame, 'clip' | 'time' | 'lang' | 'manifest' | 'colors' | 'fade' | 'blur'> & { stepCards?: (Pick<StepCards, 'rows'> & Partial<Pick<StepCards, 'area' | 'textIn'>>) | null }, ending?: { t: number; leaveBy: number }, dim = 1, leftClear: number | ((step: number) => number) = 0) {
  // the per-format factor (`clip.lineScaleFor`) where a story sets one; otherwise the 16:9 / tall pair of the days (drawnLineScale)
  const lsc = f.clip.clip as { lineScale?: number; lineScaleFor?: Partial<Record<Format, number>> } | undefined;
  if (lsc?.lineScaleFor) setLineScale(lineScaleOf(lsc, format)); else setLineScale(...drawnLineScale(f.clip));
  setBrandClear(frameRules(f.clip).lineClear);
  const at = lineAt(slotsOf(f.clip), f.time, f.fade !== false, ending);
  const text = at ? fillMarked(at.slot.text[f.lang], f.manifest, f.lang) : '';
  // A number the manifest does not have (not loaded, or not in the data) is never shown as its placeholder.
  const eyebrow = at ? (f.clip.steps[at.slot.step] as { eyebrow?: Record<Lang, string> } | undefined)?.eyebrow?.[f.lang] : undefined;
  const lake = (f.clip.clip as { caption?: string } | undefined)?.caption === 'lake';
  const sub = at?.slot.sub ? fillNumbers(at.slot.sub[f.lang], f.manifest, f.lang) : '';
  if (lake) { if (at && !/\{[\w-]+\.[\w-]+\}/.test(text + sub)) drawLakeCaption(g, w, h, format, text, sub, f.colors, at.alpha * dim); return; }
  const shown = !!at && !/\{[\w-]+\.[\w-]+\}/.test(text);
  // A step may hold its lines until its camera has landed (`fx.lineAfterLanding`; the landing read from the clip's
  // own camera), in over 0.3 s
  const landed = (() => {
    if (!at || f.fade === false || ending) return 1;
    const st = f.clip.steps[at.slot.step];
    // (`true`: every line of the step waits; a number: the lines from that one on, the earlier ones are said during the flight)
    const wait = (st?.fx as { lineAfterLanding?: boolean | number } | undefined)?.lineAfterLanding;
    // (a number: those lines' slots already start at the landing, core/short-lines.ts)
    if (wait !== true) return 1;
    const start = f.clip.steps.slice(0, at.slot.step).reduce((a, s) => a + s.duration, 0);
    return Math.min(1, Math.max(0, (f.time - start - landedAt(f.clip as never, start, st.duration)) / 0.3));
  })();
  const chap = chapterSettings(f.clip), lineStart = at ? f.clip.steps.slice(0, at.slot.step).reduce((a, st) => a + st.duration, 0) : 0, chapter = chap.kicker && !ending ? kickerAt(f.clip, at && (f.clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918' ? lineStart + 0.01 : f.time, false, chap.first)?.text[f.lang] : undefined;
  const over = eyebrow ?? chapter ?? (sub && !/\{[\w-]+\.[\w-]+\}/.test(sub) ? sub : undefined);
  // fx.motion.text on the line's step: the line enters unit by unit, on the line's own clock (never on the ending)
  const textKit = shown && at && !ending ? motionKitOf(f.clip.steps[at.slot.step]?.fx)?.text : null;
  setTextMotion(textKit?.enabled && at ? { age: f.time - at.slot.start, look: textKit, reduced: f.fade === false } : null);
  setLineAge(at ? f.time - at.slot.start : 9);
  if (shown && at) drawShortLine(g, w, h, format, text, (f.clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918' ? { ...chapterColors(f.colors, f.clip, 'mono'), ui: CASLON, mono: CASLON, text: '#2b2420', secondary: '#4a3d31', border: '#2b2420', sheet: true } : chapterColors(f.colors, f.clip, 'mono'), at.alpha * dim * landed, !!f.blur, f.stepCards?.rows ?? 1, f.stepCards?.textIn === 'blur' && f.fade !== false && !ending ? lineFocus(f.time - at.slot.start, true, h) : 0, over, typeof leftClear === 'function' ? leftClear(at.slot.step) : leftClear, isBistro(f.clip));
  setTextMotion(null);
  // The chapter title is no longer by the cue box: it stands at the top of the frame (draw-clip-frame.ts,
  // chapter-kicker.ts)
}
