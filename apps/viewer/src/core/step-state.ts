import type { Camera, AppState } from './types';
import type { Story } from './stories';
import { sceneOf, viewOf, viewPitch } from './view-mode';

export function stepCamera(s: Story, i: number): Camera {
  const step = s.steps[i];
  const [lng, lat, zoom, bearing, pitch] = step.cam;
  return { lng, lat, zoom, bearing, pitch: viewPitch(viewOf(step), pitch) };
}

/** The state patch of step i; `camera` false leaves the camera to the caller (the scroll's own glide). */
export function stepState(s: Story, i: number, opts: { flySeconds?: number; camera?: boolean } = {}): Partial<AppState> {
  const step = s.steps[i];
  const camera = opts.camera !== false;
  return {
    scene: sceneOf(s, i, camera ? opts.flySeconds : 0), story: s.id, place: step.place ?? s.place, theme: step.theme ?? s.theme,
    modules: step.modules ?? s.modules, ...(camera ? { cam: stepCamera(s, i), home: false } : {}), t: step.t ?? s.t,
    projection: step.projection ?? s.projection, epoch: step.epochRun ? undefined : step.epoch, step: i || undefined,
  };
}
