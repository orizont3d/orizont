// The place and the step being exported, in the DOM of the export page above the canvas (as d3's World Tour names
// the country above its globe), from the same source as the burned subtitle (ui/clip-overlay.ts cueAt), the .srt /
// .vtt (core/subtitles.ts cuesOf) and the alt text's place name: the clip's own cues at the frame's time.
import type { Lang } from './types';
import type { Story } from './stories';
import { cueAt, type Cue } from './subtitles';

export interface ExportNow { /** The step's place, by name. */ place: string; /** The step's title ('' without one). */ step: string; /** The cue on screen at that time, its lines joined ('' in a gap). */ line: string }

/** The step of `clip` at `time` (the same as ui/clip-overlay.ts stepAtTime). */
const stepIndexAt = (clip: Story, time: number) => {
  let acc = 0, i = 0;
  for (let k = 0; k < clip.steps.length; k++) { if (time >= acc) i = k; acc += clip.steps[k].duration; }
  return i;
};

/** What the export page says at clip time `time`: the step's place and title, and the subtitle's text then. */
export function exportNow(clip: Story, cues: Cue[], time: number, lang: Lang, placeName: (id: string) => string): ExportNow {
  const st = clip.steps[stepIndexAt(clip, time)];
  return { place: placeName(st?.place ?? clip.place), step: st?.title?.[lang] ?? '', line: cueAt(cues, time)?.text.replace(/\n/g, ' ') ?? '' };
}

/** The place line as shown: "Cluj-Napoca · The trees" (the place alone without a title). */
export const exportNowHead = (n: ExportNow) => (n.step ? `${n.place} · ${n.step}` : n.place);
/** A key that changes only when what is shown changes (the page updates the DOM then, not every frame). */
export const exportNowKey = (n: ExportNow) => `${exportNowHead(n)}\n${n.line}`;
