// The snow that GATHERS on the winter steps instead of whitening at once. A pure function of the clip's clock (Play =
// export): from the start of the first step whose fx.snow has `ramp` (seconds) and cover 'on', the amount rises
// smoothly from 0 to 1 over `ramp` seconds and stays (the pull-back keeps what has settled). The roofs take it first
// (three/roof-layer.ts, the up-facing slopes), the crowns' snow follows a little later (core/clip-fx.ts on the trees'
// season state); the ground and paths whiten through the winter palette's own long blend. Null outside a clip, or when
// no step asks: every layer keeps its own amount.
import type { Story } from './stories';

interface SnowFx { snow?: { cover?: string; ramp?: number } }
let ramp: number | null = null;
export function setSnowRamp(v: number | null) { ramp = v; }
export const snowRampNow = () => ramp;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The gathered snow at `time` seconds into the clip, 0..1, or null when no step ramps it. */
export function snowRampAt(clip: Pick<Story, 'steps'>, time: number): number | null {
  let at = 0;
  for (const st of clip.steps) {
    const s = (st.fx as SnowFx | undefined)?.snow;
    if (st.clip !== false && s?.cover === 'on' && typeof s.ramp === 'number' && s.ramp > 0) return smooth((time - at) / s.ramp);
    if (st.clip !== false) at += st.duration;
  }
  return null;
}

/** The roofs' share (first) and the crowns' share (a third of the ramp later) of the gathered snow. Pure. */
export const roofShare = (u: number) => smooth(u / 0.7);
export const crownShare = (u: number) => smooth((u - 0.3) / 0.7);
