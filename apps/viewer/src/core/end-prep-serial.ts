// Play's end card still (globe-start/still.ts, a WebGL context of its own while it renders) and the overlays that
// make their own context at the first frame (the projection morph's relief, the drawn reveal, the paving close-up)
// run in parallel at the clip's start: 3 contexts at once with the map's. With `?f=end-serial` the clip's first frame
// waits until the end card is prepared (its context already lost), then the overlay makes its own: at most 2 at once.
// The pixels do not change; only the start comes later.
export const END_SERIAL_FLAG_ID = 'end-serial';
export const END_SERIAL_FLAG = { enabled: false };

/** True when the query string carries `f=end-serial` (alone, repeated or in a comma list). */
export function endSerialOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(END_SERIAL_FLAG_ID);
}

export const DRAW_CONTEXT_FX = ['projectionMorph', 'drawn', 'closeup'] as const;

/** True when a step of the clip turns on an overlay with its own context (an fx object with `enabled`). */
export const opensDrawContext = (clip: { steps: { fx?: unknown }[] }): boolean =>
  clip.steps.some((st) => DRAW_CONTEXT_FX.some((k) => !!((st.fx as Record<string, { enabled?: boolean } | undefined> | undefined)?.[k]?.enabled)));

/** Whether the first frame waits for the end card: the switch on, a clip with such an overlay, an end card being made. */
export const endPrepHolds = (on: boolean, opens: boolean, endSettled: boolean): boolean => on && opens && !endSettled;
