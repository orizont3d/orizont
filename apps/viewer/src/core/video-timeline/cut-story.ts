import { type Format } from '../series-cards';
import { type Story, type StoryStep } from '../stories';
import { chooseApex, endView, flightOf, flightSeconds, holdOver, overviewOf, ownMove, paceStory, planFlight, restLeast, spanOf, startView, zoomBefore } from './pace-story';
import { totalSeconds } from './step-at';
import { numberStepOf, reversalsOf } from './number-step-of';
import { flyOf } from '../view-mode';
import { landsAt } from './windup-at';
import { MIN_MOVE, visibleMove } from './direct-view';

export const EXPORT_SIZE: Record<Format, [number, number]> = { '16x9': [1920, 1080], '4x5': [1080, 1350], '1x1': [1080, 1080], '9x16': [1080, 1920] };
/** The big sizes: the 16:9 and the 9:16 at 1440p. */
export const EXPORT_SIZE_BIG: Partial<Record<Format, [number, number]>> = { '16x9': [2560, 1440], '9x16': [1440, 2560] };
/** The frame an export renders at: its format's size, or the big one when asked and the format has one. */
export const exportSizeOf = (format: Format, big = false): [number, number] => (big && EXPORT_SIZE_BIG[format] ? EXPORT_SIZE_BIG[format]! : EXPORT_SIZE[format]);

/** The cut for each platform: X / Bluesky short and wide, TikTok tall in Romanian,
 *  LinkedIn 4:5 around one idea. `full` keeps the story's own length. */
export type Platform = 'full' | 'x' | 'tiktok' | 'linkedin' | 'instagram' | 'youtube';
/** Instagram's vertical Reels apart from TikTok: the same tall frame, the normal step text in the top
 *  card, never the big words (they are TikTok's alone); the story's own TikTok cut when it has no Instagram one. */
export const PLATFORM: Record<Exclude<Platform, 'full'>, { format: Format; seconds: number }> = {
  x: { format: '16x9', seconds: 10 }, tiktok: { format: '9x16', seconds: 20 }, linkedin: { format: '4x5', seconds: 30 }, instagram: { format: '9x16', seconds: 30 },
  // The long version, for YouTube: wide, with no cap on its length (a story's own `cuts.youtube`;
  // without one, the story's clip as it is, never cut down: the seconds here are only the ceiling cutStory is given)
  youtube: { format: '16x9', seconds: 3600 },
};
/** Whether a clip shows the steps' big words: only TikTok's cut, in 9:16 (a frame drawn with no platform said,
 *  a still or a test, as before: by its format). */
export const showsBigWords = (format: Format, platform?: Platform) => format === '9x16' && (platform === undefined || platform === 'tiktok');
/** The least a step keeps in a cut once its camera has landed (seconds): the view seen still. The hook (the first
 *  step) keeps more: the clip's first seconds carry it. */
const MIN_STEP = 2, MIN_HOOK = 4;

/** A cut that drops or shortens steps, never speeds up a move. Every move of the full clip runs at most at CAMERA_CAPS
 *  (paceStory), so the cut keeps each flight at that pace and makes room by holding less: the views still after landing
 *  first, then the orbits and cranes played in part (the same speed, a shorter turn), then whole steps dropped, the
 *  least important first (the middle steps, the latest first; the hook, the number step and the ending stay). When even
 *  those cannot fit at capped speed, the cut runs longer than asked, never faster. */
export function cutStory(s: Story, seconds: number): Story {
  const full = paceStory(s);
  if (totalSeconds(full) <= seconds) return full;
  const n = full.steps.length;
  const keep = new Set([0, numberStepOf(full), n - 1].filter((i) => i >= 0));
  // The least each kept step needs: its flight from the step before it in the cut (at capped speed, never shorter than
  // the full clip's flight between the same two steps), its anticipation and a still beat.
  const ov = overviewOf(full);
  const minOf = (idx: number[]) => idx.map((i, j) => (j === 0 ? Math.min(MIN_HOOK, full.steps[i].duration) : Math.max(idx[j - 1] === i - 1 ? flyOf(full.steps[i]) : 0, flightOf(full, idx[j - 1], i, ov)) + Math.max(MIN_STEP, restLeast(full.steps[i], false))));
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  let kept = full.steps.map((_, i) => i);
  // the direction carries on: of the ways to leave steps out, the one that fits with the fewest
  // turns back, then the most steps kept, then the latest ones left out (every way tried: a story has a few steps).
  const can = kept.filter((i) => i > 0 && i < n - 1 && !keep.has(i));
  if (sum(minOf(kept)) > seconds && can.length <= 12) {
    let best: { kept: number[]; key: number[] } | null = null;
    for (let mask = 0; mask < 1 << can.length; mask++) {
      const out = new Set(can.filter((_, b) => mask & (1 << b)));
      const k = kept.filter((i) => !out.has(i)), need = sum(minOf(k));
      const key = [need <= seconds ? 0 : need, reversalsOf(full, k), -k.length, -[...out].reduce((x, y) => x + y, 0)];
      const j = best ? key.findIndex((v, x) => v !== best!.key[x]) : -1;
      if (!best || (j >= 0 && key[j] < best.key[j])) best = { kept: k, key };
    }
    kept = best!.kept;
  } else for (let i = n - 2; i >= 1 && sum(minOf(kept)) > seconds; i--) if (!keep.has(i)) kept = kept.filter((k) => k !== i);
  const mins = minOf(kept);
  // The time left over goes to the kept steps in proportion to what they lose against the full clip.
  const spare = Math.max(0, seconds - sum(mins));
  const room = kept.map((i, j) => Math.max(0, full.steps[i].duration - mins[j]));
  const share = sum(room) > 0 ? Math.min(1, spare / sum(room)) : 0;
  const steps: StoryStep[] = [];
  kept.forEach((i, j) => {
    const st = full.steps[i];
    const sameFlight = j > 0 && kept[j - 1] === i - 1;
    // The flight from where the cut's previous step really ended (its hold may have been played in part): through
    // the full clip's overview when the full clip's flight between the same two steps holds it, else as chosen for this
    // pair.
    const from = j === 0 ? null : endView({ ...full, steps }, j - 1), to = startView(full, i);
    const apex = from ? chooseApex(ov, from, to, sameFlight ? st : { ...st, arc: undefined }) : null;
    const before = j > 0 ? zoomBefore(steps, j - 1, landsAt({ ...full, steps }, j - 1)) : 0;
    const fly0 = from && !st.cut ? Math.max(sameFlight ? flyOf(st) : 0, visibleMove(from, to) ? MIN_MOVE : 0, Math.ceil(flightSeconds(planFlight(from, to, st, apex, false, before)) * 10) / 10) : 0;
    const fly = st.flyMax !== undefined && fly0 > 0 ? Math.max(MIN_MOVE, Math.min(fly0, st.flyMax)) : fly0;
    const duration = Math.round(Math.max(mins[j] + room[j] * share, j === 0 ? mins[0] : fly + Math.max(MIN_STEP, restLeast(st, false))) * 10) / 10;
    const out: StoryStep = { ...st, duration, ...(from ? { fly, arc: apex ? true : undefined, apex: apex ?? undefined } : {}) };
    // A step played shorter keeps its short
    // lines in the same places of it, their moments scaled with it, so each keeps its share of the time to be read.
    // The lines for the full clip alone (`only: 'full'`) are not said in a cut.
    const said = st.short?.filter((ln) => ln.only !== 'full');
    if (said?.length && duration < st.duration) {
      const k = duration / st.duration;
      out.short = said.map((ln) => ({ ...ln, ...(ln.at !== undefined ? { at: Math.round(ln.at * k * 10) / 10 } : {}), ...(ln.to !== undefined ? { to: Math.round(ln.to * k * 10) / 10 } : {}) }));
    } else if (said && st.short && said.length !== st.short.length) out.short = said;
    // The hold played in part, at its full-clip speed: the amounts scaled by the share of its moving time it keeps.
    if (st.hold && !st.path?.length && !st.along && ownMove(st)) {
      const a = spanOf(st, j === 0 ? 0 : flyOf(st), false, false), b = spanOf(out, j === 0 ? 0 : fly, false, false);
      const k = a.to - a.from > 0 ? Math.min(1, Math.max(0, (b.to - b.from) / (a.to - a.from))) : 1;
      if (k < 1) out.hold = { ...st.hold, zoom: st.hold.zoom !== undefined ? st.hold.zoom * k : undefined, bearing: st.hold.bearing !== undefined ? st.hold.bearing * k : undefined, pitch: st.hold.pitch !== undefined ? st.hold.pitch * k : undefined };
    }
    // Measured as it plays (the anticipation's give-back adds to the move): played in still smaller part if over.
    for (let pass = 0; pass < 3 && out.hold; pass++) {
      const over = holdOver({ ...full, steps: [...steps, out] }, j);
      if (over <= 1) break;
      // A line travelled is played whole (its ribbon reaches the end): its time stretched instead.
      if (out.along) { out.duration = Math.ceil((fly + (out.duration - fly) * over * 1.02) * 10) / 10; continue; }
      const h: NonNullable<StoryStep['hold']> = out.hold, k = 0.98 / over;
      out.hold = { ...h, zoom: h.zoom !== undefined ? h.zoom * k : undefined, bearing: h.bearing !== undefined ? h.bearing * k : undefined, pitch: h.pitch !== undefined ? h.pitch * k : undefined };
    }
    // A path with no room for its move at capped speed is not played at all (a still frame, never sped up).
    if (st.path?.length && out.duration < (j === 0 ? 0 : fly) + restLeast(st)) out.path = undefined;
    // A card that waits keeps a quarter of a shortened step at most.
    if (st.cardAfter) out.cardAfter = Math.min(st.cardAfter, duration * 0.25);
    steps.push(out);
  });
  return { ...full, steps };
}
