import { type Story } from '../stories';
import { FPS, totalSeconds } from './step-at';
import { mapFrames } from './map-frames';

/** The export's expected length in seconds, from the seconds a map frame and a reused frame take on this machine. With
 *  motion blur (`sub` sub-frames) every frame redraws the map `sub` times: a moving frame is one settled draw plus
 *  `sub - 1` redraws, a held one is `sub` redraws. */
export const estimateSeconds = (s: Story, perMap: number, perHeld: number, fps = FPS, sub = 1) => {
  const total = Math.round(totalSeconds(s) * fps), map = mapFrames(s, fps);
  return map * (perMap + (sub - 1) * perHeld) + (total - map) * perHeld * sub;
};

/** The frame's time as a mono timecode for the corner of a clip (N4): weekday, ISO date and time, from a story clock
 *  'YYYY-MM-DDTHH:MM' (the place's local wall time, as the story writes it). Undefined without a clock. */
export function timecode(clock: string | undefined, lang: 'ro' | 'en'): string | undefined {
  const m = clock && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(clock);
  if (!m) return undefined;
  const day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  const names = lang === 'ro' ? ['DUM', 'LUN', 'MAR', 'MIE', 'JOI', 'VIN', 'SAM'] : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  return `${names[day]} ${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
}
