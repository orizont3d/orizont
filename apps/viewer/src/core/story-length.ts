// A story's length in the list: the steps' durations are fractional once made readable (core/reading.ts), and
// "2:23.69999999999 min" ran past the row and squeezed its title to a letter a line. Whole seconds, m:ss, no unit.
import type { Lang } from './types';

/** The total, rounded to the second. */
export const storySeconds = (steps: { duration: number }[]) => Math.round(steps.reduce((a, st) => a + st.duration, 0));

/** "2:24". */
export function clockLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Said aloud: "2 minutes 24 seconds", "2 minute 24 de secunde" (Romanian "de" from 20 up). */
export function spokenLength(seconds: number, lang: Lang): string {
  const s = Math.max(0, Math.round(seconds)), m = Math.floor(s / 60), r = s % 60;
  const de = (n: number) => (n % 100 >= 20 || (n % 100 === 0 && n > 0) ? 'de ' : '');
  const parts = lang === 'ro'
    ? [m ? `${m} ${de(m)}${m === 1 ? 'minut' : 'minute'}` : '', r || !m ? `${r} ${de(r)}${r === 1 ? 'secunda' : 'secunde'}` : '']
    : [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', r || !m ? `${r} ${r === 1 ? 'second' : 'seconds'}` : ''];
  return parts.filter(Boolean).join(' ');
}
