// What a clip shows besides its map:
// - the timecode only where the story's clock moves: a step at another hour than the story, a step that runs a clock
// (t to t2), or an effect that is time itself (the sun's arc, the blue hour, the shadows' sweep); a clock fixed over
// the whole story shows none;
// - the weather card only in the stories about the weather: the air module, or an effect of weather (rain, snow, wind
//   on the lens, sensors in the air), never because of the interface's weather widget;
// the basemap's places of interest and the place's landmarks only where the story's layers read with them
//   (the view from a point, the trips out of the city); hidden in every other clip (map/clip-declutter.ts);
// - the story's `clip: { timecode, weather, landmarks }`, when given, decides instead.
import type { Story } from './stories';

const TIME_FX = ['sunArc', 'blueHour'];
const WEATHER_FX = ['precip', 'snow', 'lensDrops', 'sensorSpheres', 'weather'];
const WEATHER_MODULES = ['aer'];
const LANDMARK_MODULES = ['vedere', 'excursii'];

const on = (fx: unknown, key: string) => { const v = (fx as Record<string, unknown> | undefined)?.[key]; return !!v && (typeof v !== 'object' || (v as { enabled?: boolean }).enabled !== false); };

export function clipShows(story: Pick<Story, 't' | 'steps' | 'modules'> & { clip?: { timecode?: boolean; weather?: boolean; landmarks?: boolean; clock?: false } }): { timecode: boolean; weather: boolean; landmarks: boolean } {
  const steps = story.steps.filter((st) => st.clip !== false);
  const timecode = steps.some((st) => (st.t && st.t !== story.t) || st.t2 || TIME_FX.some((k) => on(st.fx, k)));
  const weather = [...story.modules, ...steps.flatMap((st) => st.modules ?? [])].some((m) => WEATHER_MODULES.includes(m)) || steps.some((st) => WEATHER_FX.some((k) => on(st.fx, k)));
  const landmarks = [...story.modules, ...steps.flatMap((st) => st.modules ?? [])].some((m) => LANDMARK_MODULES.includes(m));
  return { timecode: story.clip?.timecode ?? (story.clip?.clock === false ? false : timecode), weather: story.clip?.weather ?? weather, landmarks: story.clip?.landmarks ?? landmarks };
}

/** The weather snapshot older than a day at the export (a warning, not a stop). */
export const staleWeather = (extracted: string | null | undefined, now: number) => !!extracted && now - Date.parse(extracted) > 24 * 3600 * 1000;
