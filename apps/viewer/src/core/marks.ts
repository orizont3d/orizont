// The numbered marks that tie a step's text to its callouts on the map, both ways. `[1]` in a step's text is
// the callout with `n: 1`; a click on the number in the text or on the callout lights both. A small bus, so
// the map and the text panels need not know each other.
const bus = new EventTarget();
let current: number | null = null;

export const MARK_RE = /\[(\d)\]/;
export const markNow = () => current;
export function setMark(n: number | null) { if (n === current) return; current = n; bus.dispatchEvent(new Event('mark')); }
export function onMark(cb: (n: number | null) => void): () => void { const h = () => cb(current); bus.addEventListener('mark', h); return () => bus.removeEventListener('mark', h); }
/** The text without its buttons: `[1]` as "(1)" (the clip's subtitles), or dropped (a step's short name). */
export const plainMarks = (s: string, keep = true) => s.replace(/\s?\[(\d)\]/g, keep ? ' ($1)' : '');
