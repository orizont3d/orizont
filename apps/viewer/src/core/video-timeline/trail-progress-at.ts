// The trail a step's walker follows and the metres walked at `t`, from the same ride as its position (heavy follow
// when smooth), so the 3D trail lights up behind the figure the same in Play and the export. Null outside a follow
// step.
import type { Story } from '../stories';
import { stepAt } from './step-at';
import { followSpeed, hourOf } from '../follow';
import { clockAt } from './clock-at';
import { heavyRide, lineLength } from '../heavy-follow';

export interface TrailProgress { line: [number, number][]; metres: number; length: number; reveal?: boolean }

export function trailProgressAt(s: Story, t: number): TrailProgress | null {
  const { i, start } = stepAt(s, t);
  const f = s.steps[i]?.follow;
  const rfx = s.steps[i]?.fx as { rideReveal?: boolean; rideLine?: [number, number][]; rideSpeed?: number } | undefined;
  if (!f && rfx?.rideReveal && rfx.rideLine && rfx.rideLine.length > 1) {
    const length = lineLength(rfx.rideLine);
    return { line: rfx.rideLine, metres: Math.min(length, Math.max(0, t - start) * (rfx.rideSpeed ?? 8.7)), length, reveal: true };
  }
  // A cross-section step: the point on the section line moves with the chart's sweep (ui/clip-profile.ts).
  const el = (s.steps[i] as { elevation?: { sweep?: boolean; line?: [number, number][] } } | undefined)?.elevation;
  if (!f && el?.sweep && el.line && el.line.length > 1) {
    const st = s.steps[i], u = t - start, frac = Math.min(1, Math.max(0, (u - 0.6) / Math.max(0.1, st.duration - 1.6)));
    const length = lineLength(el.line);
    return { line: el.line, metres: frac * length, length };
  }
  if (!f) return null;
  const hour = hourOf(clockAt(s, t)), u = Math.max(0, t - start), length = lineLength(f.line);
  const metres = f.smooth ? heavyRide(f, u, s.steps[i].duration, hour).s : Math.min(length, u * (f.speed ?? followSpeed(hour)));
  return { line: f.line, metres, length, reveal: !!(s.steps[i].fx as { rideReveal?: boolean } | undefined)?.rideReveal };
}
