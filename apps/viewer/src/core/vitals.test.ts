import { describe, expect, it } from 'vitest';
import { clsOf, inpOf, rate, startVitals, type Vitals } from './vitals';

describe('web vitals', () => {
  it('rates by the web.dev limits', () => {
    expect(rate('lcp', 2500)).toBe('good');
    expect(rate('lcp', 2501)).toBe('needs-improvement');
    expect(rate('lcp', 4001)).toBe('poor');
    expect(rate('inp', 200)).toBe('good');
    expect(rate('inp', 600)).toBe('poor');
    expect(rate('cls', 0.1)).toBe('good');
    expect(rate('cls', 0.2)).toBe('needs-improvement');
    expect(rate('cls', null)).toBeNull();
  });

  it('CLS is the largest session window, without the shifts after an input', () => {
    expect(clsOf([])).toBe(0);
    // one window (0, 500, 900 ms) = 0.3; a gap over 1 s, then a window of 0.25
    expect(clsOf([{ value: 0.1, startTime: 0, hadRecentInput: false }, { value: 0.1, startTime: 500, hadRecentInput: false }, { value: 0.1, startTime: 900, hadRecentInput: false },
      { value: 0.25, startTime: 3000, hadRecentInput: false }, { value: 5, startTime: 3100, hadRecentInput: true }])).toBeCloseTo(0.3);
    // a window closes at 5 s even with shifts every 0.9 s
    const steady = Array.from({ length: 10 }, (_, i) => ({ value: 0.1, startTime: i * 900, hadRecentInput: false }));
    expect(clsOf(steady)).toBeCloseTo(0.6);
  });

  it('INP is the longest interaction, one skipped per 50', () => {
    expect(inpOf([])).toBeNull();
    expect(inpOf([40, 120, 80])).toBe(120);
    const many = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100 ms: skip 2 of the longest
    expect(inpOf(many)).toBe(98);
  });

  it('collects from the observers without sending anything, null where a type is missing', () => {
    const cbs = new Map<string, (l: { getEntries(): PerformanceEntry[] }) => void>();
    class FakePO {
      static supportedEntryTypes = ['largest-contentful-paint', 'event'];
      cb: (l: { getEntries(): PerformanceEntry[] }) => void;
      constructor(cb: (l: { getEntries(): PerformanceEntry[] }) => void) { this.cb = cb; }
      observe(o: { type: string }) { cbs.set(o.type, this.cb); }
      disconnect() {}
    }
    let last: Vitals | null = null;
    const stop = startVitals(FakePO as never, (v) => { last = v; });
    const fire = (type: string, entries: object[]) => cbs.get(type)!({ getEntries: () => entries as PerformanceEntry[] });
    fire('largest-contentful-paint', [{ startTime: 900, renderTime: 1200 }]);
    fire('event', [{ interactionId: 7, duration: 64 }, { interactionId: 7, duration: 88 }, { interactionId: 0, duration: 400 }]);
    expect(last!.lcp).toEqual({ value: 1200, rating: 'good' });
    expect(last!.inp).toEqual({ value: 88, rating: 'good' });
    expect(last!.interactions).toBe(1);
    expect(last!.cls).toEqual({ value: null, rating: null }); // no layout-shift in this browser: not measured, not 0
    stop();
  });
});
