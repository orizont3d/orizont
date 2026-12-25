// The export's step switch: place, theme, layers, projection, the step's look and zoom, its marks, then the map
// settled. Moved out of App.tsx unchanged.
import type { Dispatch, SetStateAction } from 'react';
import type { Story } from '../core/stories';
import type { StepLook } from './use-shown-theme';
import type { useVideoExport } from './use-video-export';
import type { AppView } from './view';

export interface StoryStepArgs {
  update: AppView['update'];
  setStepLook: Dispatch<SetStateAction<StepLook>>;
  setStepZoom: Dispatch<SetStateAction<number | null>>;
  setExportStep: (st: Story['steps'][number] | null) => void;
  exporter: ReturnType<typeof useVideoExport>['exporter'];
}

export type ApplyStoryStep = (s: Story, st: Story['steps'][number]) => Promise<void>;

export const storyStepSwitch = ({ update, setStepLook, setStepZoom, setExportStep, exporter }: StoryStepArgs): ApplyStoryStep => async (s, st) => {
  update({ place: st.place ?? s.place, theme: st.theme ?? s.theme, modules: st.modules ?? s.modules, projection: st.projection ?? s.projection });
  setStepLook(st.preset || st.fx ? { preset: st.preset, fx: st.fx } : null);
  setStepZoom(typeof st.cam?.[2] === 'number' ? st.cam[2] : null);
  if (st.duration !== undefined) setExportStep(st);   // a cut's step (a copy, its own overrides); the ending's theme (a bare step, no duration) keeps the last step's marks
  await new Promise((r) => window.setTimeout(r, 400));
  await exporter.current?.idle();
};
