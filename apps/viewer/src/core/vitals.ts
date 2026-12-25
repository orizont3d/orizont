// The three Core Web Vitals (LCP, INP, CLS) measured in the page, as the visitor's browser sees them, with the
// browser's own PerformanceObserver (no library, nothing sent anywhere: no analytics, no third party). Always
// collected (three buffered observers, a few numbers kept); read on window.__odVitals. Written to the console only
// with `&perf=1` or `?vitals=1` (the public build's console stays quiet), once per change and as a table when the
// page is hidden. Thresholds and definitions from web.dev (LCP, INP, CLS; the "good" / "poor" limits at p75).
// Browsers without an entry type (Firefox has no layout-shift, Safari no event timing before 18.2) keep it null:
// "not measured", never 0.

export type Rating = 'good' | 'needs-improvement' | 'poor';
export interface Vital { value: number | null; rating: Rating | null }
export interface Vitals { lcp: Vital; inp: Vital; cls: Vital; /** How many interactions INP was taken from. */ interactions: number; url: string; supported: string[] }

/** web.dev limits: good up to the first, poor above the second (LCP and INP in ms, CLS unitless). */
export const LIMITS = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] } as const;

export function rate(metric: keyof typeof LIMITS, value: number | null): Rating | null {
  if (value === null) return null;
  const [good, poor] = LIMITS[metric];
  return value <= good ? 'good' : value <= poor ? 'needs-improvement' : 'poor';
}

export interface Shift { value: number; startTime: number; hadRecentInput: boolean }
/** CLS: the largest session window of layout shifts (shifts less than 1 s apart, a window at most 5 s long); shifts
 *  right after an input do not count. */
export function clsOf(shifts: Shift[]): number {
  let best = 0, sum = 0, first = -Infinity, last = -Infinity;
  for (const s of [...shifts].sort((a, b) => a.startTime - b.startTime)) {
    if (s.hadRecentInput) continue;
    if (s.startTime - last < 1000 && s.startTime - first < 5000) sum += s.value;
    else { sum = s.value; first = s.startTime; }
    last = s.startTime;
    best = Math.max(best, sum);
  }
  return best;
}

/** INP: the longest interaction, skipping one of the longest for every 50 interactions (the p98 web.dev takes).
 *  `byInteraction`: each interaction's longest event duration (ms). Null with no interaction yet. */
export function inpOf(byInteraction: number[]): number | null {
  if (!byInteraction.length) return null;
  const s = [...byInteraction].sort((a, b) => b - a);
  return s[Math.min(s.length - 1, Math.floor(s.length / 50))];
}

type Entry = PerformanceEntry & { value?: number; hadRecentInput?: boolean; interactionId?: number; renderTime?: number; loadTime?: number };
type ObserverCtor = new (cb: (list: { getEntries(): PerformanceEntry[] }) => void) => { observe(o: Record<string, unknown>): void; disconnect(): void };

interface State { lcp: number | null; shifts: Shift[]; inter: Map<number, number>; supported: string[] }

export function snapshot(st: State, url: string): Vitals {
  const cls = st.supported.includes('layout-shift') ? clsOf(st.shifts) : null;
  const inp = inpOf([...st.inter.values()]);
  return { lcp: { value: st.lcp, rating: rate('lcp', st.lcp) }, inp: { value: inp, rating: rate('inp', inp) }, cls: { value: cls, rating: rate('cls', cls) }, interactions: st.inter.size, url, supported: st.supported };
}

const loud = () => {
  if (typeof location === 'undefined') return false;
  const q = new URLSearchParams(location.search);
  return q.get('vitals') === '1' || q.get('perf') === '1' || !!(window as unknown as { __odPerfOn?: boolean }).__odPerfOn;
};

let started: (() => void) | null = null;

/** Starts the three observers (once). `PO` and `out` for the test. Returns a stop function. */
export function startVitals(PO: ObserverCtor | undefined = (globalThis as unknown as { PerformanceObserver?: ObserverCtor }).PerformanceObserver, out: (v: Vitals) => void = publish): () => void {
  if (started) return started;
  const st: State = { lcp: null, shifts: [], inter: new Map(), supported: [] };
  const types: string[] = (PO as unknown as { supportedEntryTypes?: string[] } | undefined)?.supportedEntryTypes ?? [];
  if (!PO) return () => {};
  const url = typeof location === 'undefined' ? '' : location.pathname + location.search;
  const obs: { disconnect(): void }[] = [];
  let lcpOpen = true;
  const emit = () => out(snapshot(st, url));
  const watch = (type: string, opts: Record<string, unknown>, take: (e: Entry) => void) => {
    if (types.length && !types.includes(type)) return;
    try {
      const o = new PO((list) => { for (const e of list.getEntries()) take(e as Entry); emit(); });
      o.observe({ type, buffered: true, ...opts });
      obs.push(o);
      st.supported.push(type);
    } catch { /* the type is not supported: stays null */ }
  };
  // LCP: the last candidate before the first input (the browser stops reporting after it; so do we).
  watch('largest-contentful-paint', {}, (e) => { if (lcpOpen) st.lcp = Math.round(e.renderTime || e.loadTime || e.startTime); });
  watch('layout-shift', {}, (e) => st.shifts.push({ value: e.value ?? 0, startTime: e.startTime, hadRecentInput: !!e.hadRecentInput }));
  // INP: event timing entries with an interaction id (clicks, taps, keys); 40 ms threshold as web-vitals uses.
  watch('event', { durationThreshold: 40 }, (e) => { if (e.interactionId) st.inter.set(e.interactionId, Math.max(st.inter.get(e.interactionId) ?? 0, e.duration)); });
  watch('first-input', {}, () => { lcpOpen = false; });
  const hidden = () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { lcpOpen = false; const v = snapshot(st, url); out(v); if (loud()) console.table({ LCP: v.lcp, INP: v.inp, CLS: v.cls }); } };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', hidden);
  emit();
  started = () => { for (const o of obs) o.disconnect(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', hidden); started = null; };
  return started;
}

let lastLine = '';
/** window.__odVitals, and a console line when asked for (`&perf=1`, `?vitals=1`) and the figures changed. */
export function publish(v: Vitals) {
  if (typeof window === 'undefined') return;
  (window as unknown as { __odVitals?: Vitals }).__odVitals = v;
  if (!loud()) return;
  const f = (x: Vital, unit: string, d = 0) => (x.value === null ? 'n/a' : `${x.value.toFixed(d)}${unit} ${x.rating}`);
  const line = `[vitals] LCP ${f(v.lcp, ' ms')} · INP ${f(v.inp, ' ms')} (${v.interactions}) · CLS ${f(v.cls, '', 3)}`;
  if (line !== lastLine) { lastLine = line; console.info(line); }
}

/** The figures for a report (the Play report's perf line): null before the start. */
export const vitalsNow = (): Vitals | null => (typeof window === 'undefined' ? null : (window as unknown as { __odVitals?: Vitals }).__odVitals ?? null);
