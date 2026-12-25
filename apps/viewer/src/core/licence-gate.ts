// Applied once, as the content is loaded (core/load-content.ts), so the app, the export, the storyboard and the tests
// all read the same story. A step's `fallback` (and a hand-written cut's own) is merged over it, a null taking a field
// out; `clip: false` leaves the step (and its cut entries) out of the clip.
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story, StoryStep } from './stories';
import type { Place } from './types';

/** The sources of `needs` that are missing from the place or marked unconfirmed. */
export const unconfirmedOf = (needs: string[] | undefined, place: Place | undefined) => (needs ?? []).filter((id) => !id.startsWith(DATA) && (!place?.sources[id] || place.sources[id].unconfirmed));

// A step may also stand on DATA the place may not have yet: `needs: ["data:flood-anar"]` names a layer of the place's
// manifest (the pipeline step that writes it has to have run, with at least one feature). Such a need is not a
// licence: it is read with the manifest (dataGate, in the app once the manifest is in), and until the data is there
// the step plays the same `fallback`. Null over wrong: a step never shows a figure or a layer it does not have.
const DATA = 'data:';
/** The manifest layers a step's `needs` names (`data:<layer>`). */
export const dataNeedsOf = (needs: string[] | undefined) => (needs ?? []).filter((id) => id.startsWith(DATA)).map((id) => id.slice(DATA.length));
/** The layers of `needs` the manifest does not have (no manifest yet, no entry, or an entry without a feature). */
export const missingDataOf = (needs: string[] | undefined, manifest: Manifest | null | undefined) => dataNeedsOf(needs).filter((id) => !((manifest?.[id]?.count ?? 0) > 0));

const merge = <T extends object>(base: T, over: object | undefined): T => {
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over ?? {})) { if (v === null) delete out[k]; else out[k] = v; }
  return out as T;
};
const bare = <T extends { needs?: unknown; fallback?: unknown }>({ needs: _n, fallback: _f, ...rest }: T) => rest;
/** A step as the licence gate leaves it when its licences are fine: bare, unless it still waits for its data. */
const forData = <T extends { needs?: string[]; fallback?: unknown }>(x: T, needs: string[] | undefined = x.needs) => {
  const data = (needs ?? []).filter((id) => id.startsWith(DATA));
  return data.length ? { ...bare(x), needs: data, ...(x.fallback ? { fallback: x.fallback } : {}) } : bare(x);
};

export function gateStory(s: Story, place: Place | undefined, preview = false): Story {
  if (!s.steps.some((st) => st.needs)) return s;
  const off = (st: StoryStep | undefined) => !preview && !!st && unconfirmedOf(st.needs, place).length > 0;
  const steps = s.steps.map((st) => (off(st) ? merge(bare(st), st.fallback) : forData(st)) as StoryStep);
  const cuts = s.cuts && Object.fromEntries(Object.entries(s.cuts).map(([k, list]) => [k, (list ?? []).flatMap((c) => {
    if (!off(s.steps[c.step])) return [forData(c as { needs?: string[]; fallback?: unknown }, s.steps[c.step]?.needs) as typeof c];
    const e = merge(bare(c), c.fallback);
    return steps[c.step]?.clip === false || e.clip === false ? [] : [e];
  })])) as Story['cuts'];
  return { ...s, steps, ...(cuts ? { cuts } : {}) };
}

/** The story with the steps whose data the place does not have played as their `fallback` (and the cuts' entries
 *  of those steps as their own), the others as written; `needs` and `fallback` are taken off either way.
 *  `preview` (`?licence=preview`) shows the steps as written. A story without such a step comes back as it is. */
export function dataGate(s: Story, manifest: Manifest | null | undefined, preview = false): Story {
  if (!s.steps.some((st) => dataNeedsOf(st.needs).length)) return s;
  const waits = (st: StoryStep | undefined) => !!st && dataNeedsOf(st.needs).length > 0;
  const off = (st: StoryStep | undefined) => !preview && !!st && missingDataOf(st.needs, manifest).length > 0;
  const steps = s.steps.map((st) => (!waits(st) ? st : off(st) ? merge(bare(st), st.fallback) : bare(st)) as StoryStep);
  const cuts = s.cuts && Object.fromEntries(Object.entries(s.cuts).map(([k, list]) => [k, (list ?? []).flatMap((c) => {
    if (!waits(s.steps[c.step])) return [c];
    if (!off(s.steps[c.step])) return [bare(c)];
    const e = merge(bare(c), c.fallback);
    return steps[c.step]?.clip === false || e.clip === false ? [] : [e];
  })])) as Story['cuts'];
  return { ...s, steps, ...(cuts ? { cuts } : {}) };
}
