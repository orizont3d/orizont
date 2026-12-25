// The lit share of the hour (core/windows litShare) is reached over `seconds` from `from` of it at the step's start;
// each window keeps its own hash threshold (three/city-shaders.ts), so the order is fixed and the export draws the
// same window on the same frame. A model, never data: the windows' order is a hash, not who is home (labelled 'model'
// in the method line).
import type { Story } from '../core/stories';
import { smooth, stepAt } from './step-clock';

export interface LightsOnLook { enabled: boolean; /** Seconds to reach the hour's share. */ seconds: number; /** Share of it at the step's start, 0..1. */ from: number; /** Seconds into the step before the first comes on. */ delay: number }
export const LIGHTS_ON: LightsOnLook = { enabled: false, seconds: 6, from: 0.15, delay: 0.4 };

/** The gain on the hour's lit share `into` seconds into the step: `from` .. 1 on a smoothstep; 1 under reduced motion. */
export function lightsOnGain(look: LightsOnLook, into: number, reduced = false): number {
  if (!look.enabled || reduced) return 1;
  return look.from + (1 - look.from) * smooth((into - look.delay) / Math.max(0.1, look.seconds));
}

/** The gain at clip time `t`, from that step's `fx.lightsOn`; 1 where the step does not ask for it. */
export function lightsOnAt(s: Pick<Story, 'steps'>, t: number, reduced = false): number {
  const st = stepAt(s, t);
  const f = st?.fx.lightsOn as Partial<LightsOnLook> | undefined;
  if (!st || !f?.enabled) return 1;
  return lightsOnGain({ ...LIGHTS_ON, ...f, enabled: true }, st.into, reduced);
}

// The gain the city layer reads every frame (set by the clip's clock, ClipPreview / VideoExport); 1 outside a clip.
let gain = 1;
export const windowsGain = () => gain;
export function setLightsOn(g: number) { gain = Math.min(1, Math.max(0, g)); }
