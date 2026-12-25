import { describe, expect, it } from 'vitest';
import { liveLabel, liveOfSource, liveState, markLive, onLive } from './live-status';

describe('the live services as this browser saw them (F1)', () => {
  it('keeps the last answer and a failure after it, and tells the listeners', () => {
    let calls = 0;
    const off = onLive(() => { calls++; });
    markLive('quakes', true, new Date(2026, 9, 22, 14, 2));
    markLive('quakes', false, new Date(2026, 9, 22, 14, 5));
    off();
    markLive('quakes', true, new Date(2026, 9, 22, 14, 9));
    expect(calls).toBe(2);
    expect(liveState('quakes').ok?.getMinutes()).toBe(9);
  });

  it('says not read yet, the time and minutes ago, or the failure', () => {
    const now = new Date(2026, 9, 22, 14, 10);
    expect(liveLabel({}, now, 'en')).toBe('not read yet');
    expect(liveLabel({ ok: new Date(2026, 9, 22, 14, 7) }, now, 'en')).toBe('14:07, 3 min ago');
    expect(liveLabel({ ok: new Date(2026, 9, 22, 14, 1), failed: new Date(2026, 9, 22, 14, 5) }, now, 'en')).toBe('failed at 14:05; last answer 14:01');
    expect(liveLabel({ failed: new Date(2026, 9, 22, 14, 5) }, now, 'ro')).toBe('nu a răspuns la 14:05');
  });

  it('knows which map sources are live services', () => {
    expect(liveOfSource('openmaptiles', 'vector')).toBe('basemap');
    expect(liveOfSource('cluj-napoca/terrain', 'raster-dem')).toBe('terrain');
    expect(liveOfSource('home/lights', 'raster')).toBe('night-lights');
    expect(liveOfSource('cluj-napoca/trees', 'vector')).toBeNull();
  });
});

describe('the answer a layer may show as current (F1)', () => {
  it('is null before any answer and after a failure, the time otherwise', async () => {
    const { liveCurrentAt } = await import('./live-status');
    const ok = new Date(2026, 10, 18, 14, 0), failed = new Date(2026, 10, 18, 14, 5);
    expect(liveCurrentAt({})).toBeNull();
    expect(liveCurrentAt({ ok })).toBe(ok);
    expect(liveCurrentAt({ ok, failed })).toBeNull();
    expect(liveCurrentAt({ ok: failed, failed: ok })).toBe(failed);
  });
});
