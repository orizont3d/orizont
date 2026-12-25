// The lower the camera looks (a high pitch, the ride's street view), the softer the far city towards the horizon,
// sharp from the frame's focus line down; looking straight down nothing blurs. A photograph's look, not data
// ('illustrative').
import { smooth } from './step-clock';

export interface FarFocusLook { enabled: boolean; /** The sharp line, share of the frame's height from the bottom. */ focusY: number; /** Blur at the top at full tilt (share of the frame's height). */ blur: number; /** Pitch (deg) where it starts and where it is full. */ fromPitch: number; toPitch: number }
export const FAR_FOCUS: FarFocusLook = { enabled: false, focusY: 0.55, blur: 0.006, fromPitch: 45, toPitch: 78 };

export function farBlur(look: FarFocusLook, y: number, pitch: number): number {
  if (!look.enabled) return 0;
  const tilt = smooth((pitch - look.fromPitch) / Math.max(1, look.toPitch - look.fromPitch));
  return look.blur * tilt * smooth((y - look.focusY) / Math.max(0.05, 1 - look.focusY));
}
