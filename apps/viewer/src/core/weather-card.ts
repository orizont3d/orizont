// The real weather in frame: a small card with the temperature, the wind, the sky and the hour it
// is read for, plus its source, so every day's map shows it is "now". Read from the same snapshot and the same readers
// that drive the fog, the clouds and the rain (clouds.json, real-clouds.ts), so the card and the layers never disagree.
// Pure: the hour comes from the clock's `t` (an export passes the clip's), never from the wall clock. Null over wrong:
// no snapshot, no clock or an hour outside the snapshot gives no card, and the UI says "no data".
import { cloudsAt, fogAt, overcastAt, RAIN_MM, SNOW_CM, temperatureAt, weatherAt, wind10At, type CloudSnapshot } from './real-clouds';
import type { Lang } from './types';

export type Sky = 'clear' | 'partly' | 'cloudy' | 'overcast' | 'fog' | 'rain' | 'snow';

export interface WeatherCard {
  /** The snapshot's hour used, local 'YYYY-MM-DDTHH:00'. */
  hour: string;
  tempC: number | null;
  wind: { kmh: number; from: number } | null;
  sky: Sky | null;
  /** True when the hour is after the snapshot was taken: a forecast, said so on the card. */
  forecast: boolean;
}

/** Cloud cover bands for the sky word (WMO-like oktas, rounded): under 20 % clear, under 60 % partly, overcast from
 *  85 % (the same threshold as overcastAt). */
export const CLEAR_MAX = 20, PARTLY_MAX = 60;

/** The card at local time `t`; `extractedLocal` is when the snapshot was taken, in the place's local time
 *  ('YYYY-MM-DDTHH:MM'), to tell a reading from a forecast. Null when nothing at all is known for that hour. */
export function weatherCard(snap: CloudSnapshot | null | undefined, t: string | undefined, extractedLocal?: string): WeatherCard | null {
  if (!snap || !t || t.length < 13) return null;
  const clouds = cloudsAt(snap, t), wx = weatherAt(snap, t);
  const tempC = temperatureAt(snap, t), wind = wind10At(snap, t);
  const hour = clouds?.hour ?? wx?.hour;
  if (!hour || (clouds === null && tempC === null && wind === null && wx === null)) return null;
  let sky: Sky | null = null;
  if (wx && wx.snowCm >= SNOW_CM) sky = 'snow';
  else if (wx && wx.rainMm >= RAIN_MM) sky = 'rain';
  else if (fogAt(snap, t)) sky = 'fog';
  else if (clouds) {
    const pct = clouds.coverage * 100;
    sky = overcastAt(snap, t) ? 'overcast' : pct < CLEAR_MAX ? 'clear' : pct < PARTLY_MAX ? 'partly' : 'cloudy';
  }
  return { hour, tempC, wind, sky, forecast: !!extractedLocal && hour.slice(0, 13) > extractedLocal.slice(0, 13) };
}

const SKY: Record<Lang, Record<Sky, string>> = {
  ro: { clear: 'Senin', partly: 'Parțial noros', cloudy: 'Noros', overcast: 'Cer acoperit', fog: 'Ceață', rain: 'Ploaie', snow: 'Ninsoare' },
  en: { clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', overcast: 'Overcast', fog: 'Fog', rain: 'Rain', snow: 'Snow' },
};

const POINTS: Record<Lang, string[]> = {
  ro: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSV', 'SV', 'VSV', 'V', 'VNV', 'NV', 'NNV'],
  en: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
};

/** Where the wind blows from, on 16 points (0 = from the north). */
export const compassPoint = (from: number, lang: Lang): string => POINTS[lang][Math.round((((from % 360) + 360) % 360) / 22.5) % 16];

const MONTHS: Record<Lang, string[]> = {
  ro: ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const dayMonth = (iso: string, lang: Lang) => `${+iso.slice(8, 10)} ${MONTHS[lang][+iso.slice(5, 7) - 1]}`;

export interface WeatherLines { main: string; sky: string; when: string; source: string }

/** The card's text: what is known, a dash where a value is missing (never a guess). */
export function weatherLines(card: WeatherCard, lang: Lang, extractedLocal?: string): WeatherLines {
  const ro = lang === 'ro';
  const temp = card.tempC === null ? '- °C' : `${card.tempC} °C`;
  const wind = card.wind ? `${ro ? 'vânt' : 'wind'} ${Math.round(card.wind.kmh)} km/h ${ro ? 'din' : 'from'} ${compassPoint(card.wind.from, lang)}` : `${ro ? 'vânt' : 'wind'} -`;
  const at = `${card.hour.slice(11, 16)}, ${dayMonth(card.hour, lang)}`;
  const when = card.forecast && extractedLocal
    ? (ro ? `${at} · prognoza din ${dayMonth(extractedLocal, lang)}` : `${at} · forecast of ${dayMonth(extractedLocal, lang)}`)
    : at;
  return { main: `${temp} · ${wind}`, sky: card.sky ? SKY[lang][card.sky] : (ro ? 'Cer: -' : 'Sky: -'), when, source: 'Open-Meteo' };
}

/** What the screen reader hears once: the card in one sentence, or that there is no data. */
export function weatherAnnouncement(card: WeatherCard | null, lang: Lang, extractedLocal?: string): string {
  const ro = lang === 'ro';
  if (!card) return ro ? 'Vremea: fără date pentru această oră.' : 'Weather: no data for this hour.';
  const l = weatherLines(card, lang, extractedLocal);
  return `${ro ? 'Vreme' : 'Weather'}: ${l.main}, ${l.sky.toLowerCase()}, ${l.when}, Open-Meteo.`;
}

export const NO_DATA: Record<Lang, string> = { ro: 'Vremea: fără date', en: 'Weather: no data' };
