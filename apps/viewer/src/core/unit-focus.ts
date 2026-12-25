// The neighbourhood in focus, shared by a chart and the map: a bar hovered names it, the map lights it; a
// neighbourhood hovered on the map names it, the chart lights its bar. A chart of neighbourhoods says it is there, so
// the map loads the outlines it needs.
const bus = new EventTarget();
let current: string | null = null;

export const focusedUnit = () => current;
export function focusUnit(name: string | null) { if (name === current) return; current = name; bus.dispatchEvent(new Event('focus')); }
export function onUnitFocus(cb: (name: string | null) => void): () => void { const h = () => cb(current); bus.addEventListener('focus', h); return () => bus.removeEventListener('focus', h); }
// The map's hover lives only while a chart of neighbourhoods is on screen (it lingered on every later day).
let charts = 0;
/** A chart of units is shown; call the returned function when it goes. */
export function unitChartShown(): () => void {
  charts++; bus.dispatchEvent(new Event('chart'));
  let done = false;
  return () => { if (done) return; done = true; charts--; if (!charts) focusUnit(null); bus.dispatchEvent(new Event('chart')); };
}
/** Told whether any chart of units is on screen, at every change. */
export function onUnitChart(cb: (shown: boolean) => void): () => void { const h = () => cb(charts > 0); bus.addEventListener('chart', h); return () => bus.removeEventListener('chart', h); }
