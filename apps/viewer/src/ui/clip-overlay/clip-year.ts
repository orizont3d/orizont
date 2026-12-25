import { type Story } from '../../core/stories';
import { type RevealLook } from '../../core/reveal';
import { type Manifest } from '@orizont3d/data/manifest';
import { modules } from '../../core/modules';
import { stepAtTime } from './step-at-time';
import { hectareRun } from './hectare-run';
import { cutClock, epochNow, epochRange } from '../../core/hectare-rise';
import { type Lang } from '../../core/types';
import { yearAt } from '../../core/video-timeline';

/** The reveal's year at `time` (M3), with its label and size, for a clip whose layers run through the years. On a
 *  step of rising hectares, the epoch rising, as its range with the dataset's note under it, never a year; shown only
 *  while the epochs run or where one epoch alone is on the map (never over the whole map). */
export function clipYear(clip: Story, time: number, look?: RevealLook, manifest: Manifest | null = null) {
  const grower = clip.modules.map((id) => modules[id]).find((mod) => mod?.epochs);
  const { i, start } = stepAtTime(clip, time);
  const run = hectareRun(clip.steps[i], manifest);
  if (run && grower?.epochs) {
    const value = run.look.seconds > 0 || run.schedule.length === 1 ? epochNow(cutClock(time - start, run.look.cut), run.schedule) : undefined;
    return { value, of: (lang: Lang) => (value !== undefined ? { value, label: run.note?.[lang] ?? grower.epochs!.label[lang], size: look?.counterSize ?? 9, text: epochRange(value, run.epochs, lang) } : undefined) };
  }
  // The pace is the step's own (`fx.reveal.yearsPerSecond`) when it has one, else the look's, else 8: the counter, the
  // chart's cursor, the map's filter and the export all read this one function, so they are always at the same year.
  const own = (clip.steps[i]?.fx as { reveal?: { yearsPerSecond?: number } } | undefined)?.reveal?.yearsPerSecond;
  const value = grower?.epochs ? yearAt(clip, time, grower.epochs.values, own ?? look?.yearsPerSecond ?? 8) : undefined;
  return { value, of: (lang: Lang) => (value !== undefined && grower?.epochs ? { value, label: grower.epochs.label[lang], size: look?.counterSize ?? 9, text: undefined as string | undefined } : undefined) };
}
