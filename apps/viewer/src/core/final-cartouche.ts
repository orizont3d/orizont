// The full cartouche, only on the clip's final frame (the day's closing card), so the clip itself stays clean. A
// cartographic title (the area, the subject, the date of the map), the range of scales the clip moved through (read
// from its cameras, never typed), north, the projection; the sources are already on the card. Three short lines,
// restrained. Pure: the same text for the same story, whatever the clock or the machine.
import { roundRatio, scaleRatio } from './scale';
import type { Lang } from './types';

export interface CartoucheStep { cam: readonly number[]; projection?: string }
export interface FinalCartouche { title: string; lines: string[] }

const MONTHS: Record<Lang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ro: ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'],
};
export function mapDate(t: string | undefined, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t ?? '');
  if (!m || +m[2] < 1 || +m[2] > 12) return '';
  return `${+m[3]} ${MONTHS[lang][+m[2] - 1]} ${m[1]}`;
}

/** Under this zoom the view is the globe: a "1:N" there is not a scale (the study, 4.2). */
export const GLOBE_BELOW_ZOOM = 5;
const digits = (n: number, lang: Lang) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ro' ? '.' : ',');

/** The scales the clip's cameras moved through, largest first ("1:4,100 to 1:250,000"), or '' with no map view. */
export function scaleRange(steps: readonly CartoucheStep[], lang: Lang): string {
  const ns = steps.filter((s) => s.cam.length >= 3 && s.cam[2] >= GLOBE_BELOW_ZOOM && s.projection !== 'globe').map((s) => roundRatio(scaleRatio(s.cam[1], s.cam[2])));
  if (!ns.length) return '';
  const lo = Math.min(...ns), hi = Math.max(...ns);
  return lo === hi ? `1:${digits(lo, lang)}` : `1:${digits(lo, lang)} ${lang === 'ro' ? 'până la' : 'to'} 1:${digits(hi, lang)}`;
}

/** North up on every view, or turning with the camera (the frames then carry the arrow, core/north-arrow.ts). */
export function northLine(steps: readonly CartoucheStep[], lang: Lang): string {
  const turned = steps.some((s) => Math.abs((((s.cam[3] ?? 0) % 360) + 540) % 360 - 180) >= 1);
  if (lang === 'ro') return turned ? 'nordul se rotește cu camera (săgeata din cadru)' : 'nordul sus';
  return turned ? 'north turns with the camera (the arrow on the frame)' : 'north up';
}

const T = {
  en: { scale: 'Scale', center: 'at the frame\'s center', projection: 'Web Mercator (EPSG:3857), the globe at the end' },
  ro: { scale: 'Scara', center: 'la centrul cadrului', projection: 'Web Mercator (EPSG:3857), globul la final' },
};

/** The final frame's cartouche for a clip; what cannot be read (no date, no map view) is left out, never guessed. */
export function finalCartouche(story: { title: Record<Lang, string>; t?: string }, steps: readonly CartoucheStep[], area: string, lang: Lang): FinalCartouche {
  const title = [area, story.title[lang], mapDate(story.t, lang)].filter(Boolean).join(' · ');
  const range = scaleRange(steps, lang);
  const lines = [...(range ? [`${T[lang].scale} ${range}, ${T[lang].center}`] : []), `${northLine(steps, lang).replace(/^./, (c) => c.toUpperCase())} · ${T[lang].projection}`];
  return { title, lines };
}

export function finalCartoucheOn(story: { clip?: { finalCartouche?: boolean } }): boolean {
  return story.clip?.finalCartouche === true;
}
