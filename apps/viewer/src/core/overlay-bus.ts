export type OverlayGroup = 'bar' | 'end';
export const OVERLAY_EVENT = 'od-overlay-open';
export interface OverlayOpen { group: OverlayGroup; id: string }

/** Says that `id` of `group` has just opened: the group's other members close. */
export function announceOpen(group: OverlayGroup, id: string, target: EventTarget | undefined = typeof window === 'undefined' ? undefined : window): void {
  target?.dispatchEvent(new CustomEvent<OverlayOpen>(OVERLAY_EVENT, { detail: { group, id } }));
}

/** Calls `close` when another member of `group` opens; returns the stop. */
export function onOtherOpen(group: OverlayGroup, id: string, close: () => void, target: EventTarget | undefined = typeof window === 'undefined' ? undefined : window): () => void {
  const f = (e: Event) => { const d = (e as CustomEvent<OverlayOpen>).detail; if (d && d.group === group && d.id !== id) close(); };
  target?.addEventListener(OVERLAY_EVENT, f);
  return () => target?.removeEventListener(OVERLAY_EVENT, f);
}
