/** `clipAt=<seconds>` in a story's link opens Play held at that moment of the full clip (the steps marked
 *  `clip: false` take no time in it), for a still of the clip's own frame (the covers, the first frame's check, `npm run
 *  thumbs`): the step and the seconds into it; null without it. */
export function clipMoment(search: string, steps: { duration: number; clip?: boolean }[]): { step: number; into: number } | null {
  const raw = new URLSearchParams(search).get('clipAt');
  const t = raw === null || raw === '' ? NaN : Number(raw);
  if (!Number.isFinite(t) || t < 0 || !steps.length) return null;
  let at = 0, last = -1;
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].clip === false) continue;
    last = i;
    if (t < at + steps[i].duration) return { step: i, into: t - at };
    at += steps[i].duration;
  }
  return last < 0 ? null : { step: last, into: Math.max(0, steps[last].duration - 0.001) };
}
