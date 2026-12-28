// The rules of a clip's frame a story may set for itself (`clip.*`): each one a field of the story file, read by Story
// and Video alike, with one default for every story. None is read from the story's id, day or theme.
import type { Story } from './stories';

export interface FrameRules {
  /** The credit line starts with "Sources" when it names more than one. */ sourcePlural: boolean;
  /** The centered credit line (`clip.sourceCenter`) keeps clear of the brand. */ sourceClear: boolean;
  /** The short lines take the tall formats' own size (`clip.lineScaleTall`, a layout's); false: the 16:9 size there too. */ lineTall: boolean;
  /** The short lines keep clear of the brand, and move for a card only where they would touch it. */ lineClear: boolean;
  /** The clip's scales stand by the timecode; false: only where the story asks for them (`clip.timeScale`). */ scaleLine: boolean;
  /** When the north arrow shows: 'seen' = when the view does not read as north up; 'turned' = on any turned view. */ northWhen: 'seen' | 'turned';
}
export const FRAME_RULES: FrameRules = { sourcePlural: true, sourceClear: true, lineTall: true, lineClear: true, scaleLine: true, northWhen: 'seen' };

export function frameRules(story: Pick<Story, 'clip'>): FrameRules {
  const c = (story.clip ?? {}) as Partial<FrameRules>;
  return Object.fromEntries(Object.entries(FRAME_RULES).map(([k, v]) => [k, c[k as keyof FrameRules] ?? v])) as unknown as FrameRules;
}
