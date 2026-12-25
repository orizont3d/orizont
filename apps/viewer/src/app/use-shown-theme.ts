// The theme as shown, derived in one place: the theme of the link, its preset, the edits of the tuning panel, the
// look of the story step on screen, the generalization by the step's zoom and the light 2D mode. Everything that
// draws (the map, the panels, the CSS variables) reads the result.
import { useLayoutEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { themeAsShown } from '../core/config';
import { generalizeTheme, type StoryGeneralize } from '../core/generalize';
import { storyThreshold } from '../core/story-generalize-flag';
import { liteTheme } from '../core/lite-fx';
import { stepThemes } from '../core/step-theme';
import { storyById, withoutEffects, type Story } from '../core/stories';
import type { Theme } from '../core/types';

/** A story step's own look: its preset and its fx, laid over the theme. */
export type StepLook = { preset?: string; fx?: Record<string, unknown> } | null;

/** The look and the camera zoom of the step on screen. Both are known from the link before the first frame. */
export function useStepLook() {
  // A story step's own look: its preset and fx over the theme, in Explore, Play and the export. The step's look known
  // from the link before the first frame, so the map is built in the day's look from the start.
  const [stepLook, setStepLook] = useState<{ preset?: string; fx?: Record<string, unknown> } | null>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const st = storyById(q.get('story') ?? undefined);
      const i = Math.max(0, Math.min((st?.steps.length ?? 1) - 1, (Number(q.get('s')) || 1) - 1));
      const own = st?.steps[q.get('play') === '1' ? i : 0];
      return own && (own.preset || own.fx) ? { preset: own.preset, fx: own.fx as Record<string, unknown> | undefined } : null;
    } catch { return null; }
  });
  // The zoom of the step's camera, so a wide step gets the theme without its details (core/generalize.ts).
  const [stepZoom, setStepZoom] = useState<number | null>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const st = storyById(q.get('story') ?? undefined);
      const i = Math.max(0, Math.min((st?.steps.length ?? 1) - 1, (Number(q.get('s')) || 1) - 1));
      const z = st?.steps[q.get('play') === '1' ? i : 0]?.cam?.[2];
      return typeof z === 'number' ? z : null;
    } catch { return null; }
  });
  return { stepLook, setStepLook, stepZoom, setStepZoom };
}

/** The theme as shown. `baseTheme` is the theme with its preset only (what the tuning panel edits); `lookTheme` adds
 *  the tuning, the step's look and the light 2D mode (the map's look key); `theme` is `lookTheme` generalized for a
 *  wide step, the one that is drawn. */
export function useShownTheme({ themeId, presetName, tune, stepLook, stepZoom, lite, story, storyOn }: { themeId: string; presetName: string | null; tune: Partial<Theme>; stepLook: StepLook; stepZoom: number | null; lite: boolean; story?: StoryGeneralize | null; storyOn?: boolean }) {
  const shownPreset = stepLook?.preset ?? presetName;
  const baseTheme = useMemo(() => themeAsShown(themeId, shownPreset), [themeId, shownPreset]);
  // The look before the generalization (`lookTheme`, the map's look key) and the theme drawn; a step crossing the
  // detail threshold changes only the second, a state of the kept layers (map/step-plan.ts).
  const lookTheme = useMemo(() => { const raw = stepThemes(themeId, shownPreset, stepLook?.fx, tune, null).raw; return lite ? liteTheme(raw) : raw; }, [themeId, shownPreset, stepLook, tune, lite]);
  // The open story's own threshold (`generalize.detailMinZoom`), only with ?f=prag-poveste
  // (core/story-generalize-flag.ts)
  const own = storyThreshold(story, storyOn)?.generalize?.detailMinZoom;
  const theme = useMemo(() => { const g = generalizeTheme(lookTheme, stepZoom, own === undefined ? null : { generalize: { detailMinZoom: own } }); return lite ? liteTheme(g) : g; }, [lookTheme, stepZoom, lite, own]);
  return { shownPreset, baseTheme, lookTheme, theme };
}

/** The theme the map draws: the theme as shown, less the effects the open story turns off. */
export function useMapTheme(theme: Theme, story: Story | null | undefined) {
  // The map's theme without the effects the story turns off ("!traffic", core/stories.ts withoutEffects).
  const storyOff = story?.effects?.filter((e) => e.startsWith('!')).join(',') ?? '';
  const mapTheme = useMemo(() => withoutEffects(theme, storyOff ? storyOff.split(',') : undefined), [theme, storyOff]);
  return mapTheme;
}

/** The step on screen sets the look and the zoom (not while an export runs: the export sets them per step itself). */
export function useStepLookSync(stepOwn: Story['steps'][number] | undefined, exportOpen: boolean, setStepLook: Dispatch<SetStateAction<StepLook>>, setStepZoom: Dispatch<SetStateAction<number | null>>) {
  // Before the browser paints (a layout effect), so a day opened from the list draws in its own look at once.
  useLayoutEffect(() => {
    if (exportOpen) return;
    setStepLook(stepOwn && (stepOwn.preset || stepOwn.fx) ? { preset: stepOwn.preset, fx: stepOwn.fx } : null);
    setStepZoom(typeof stepOwn?.cam?.[2] === 'number' ? stepOwn.cam[2] : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the two setters are state setters, stable
  }, [stepOwn, exportOpen]);
}
