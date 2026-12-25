// The automatic 2D on a weak phone (core/lite-auto-flag.ts) is on at launch; with the default off, only when the
// link asks for it with?f=lite-auto. The link's ?mode=2d still switches, and an export or a capture link never
// does.
import { describe, expect, it } from 'vitest';
import { LITE_AUTO_DEFAULT, liteAutoOn } from './lite-auto-flag';
import { resolveMode, slowAfterMeasure, type LiteSignals } from './lite-mode';

const weak: LiteSignals = { webgl: true, deviceMemory: 2, cores: 8, maxTextureSize: 8192, mobile: true, slowBefore: true, saveData: true };
const decide = (search: string, stored: '2d' | '3d' | null = null, byDefault = false) => resolveMode({ search, stored, signals: weak, auto: liteAutoOn(search, byDefault) });

describe('lite-auto flag', () => {
  it('is on at launch', () => {
    expect(LITE_AUTO_DEFAULT).toBe(true);
    expect(liteAutoOn('')).toBe(true);
    expect(decide('', null, true).mode).toBe('2d');
  });
  it('with the default off: on only with ?f=lite-auto', () => {
    expect(liteAutoOn('', false)).toBe(false);
    expect(liteAutoOn('?mode=2d', false)).toBe(false);
    expect(liteAutoOn('?f=lite', false)).toBe(false);
    expect(liteAutoOn('?f=lite-auto', false)).toBe(true);
    expect(liteAutoOn('?f=osm,lite-auto', false)).toBe(true);
    expect(liteAutoOn('?f=osm&f=lite-auto', false)).toBe(true);
    expect(liteAutoOn('', true)).toBe(true);
  });
  it('flag off: a weak phone stays in 3D, and the frame measure does not switch it', () => {
    const d = decide('');
    expect(d).toEqual({ mode: '3d', reason: null, source: 'auto' });
    expect(slowAfterMeasure(d, { tier: 'low', source: 'measure', provisional: false }, true, liteAutoOn('', false))).toBe(false);
  });
  it('flag on: a weak phone goes 2D by itself', () => {
    expect(decide('?f=lite-auto').mode).toBe('2d');
    expect(slowAfterMeasure({ mode: '3d', reason: null, source: 'auto' }, { tier: 'low', source: 'measure', provisional: false }, true, true)).toBe(true);
  });
  it('?mode=2d (and ?lite=1) switch with the flag off; the visitor\'s choice is kept', () => {
    expect(decide('?mode=2d')).toEqual({ mode: '2d', reason: 'link', source: 'link' });
    expect(decide('?lite=1').mode).toBe('2d');
    expect(decide('', '2d')).toEqual({ mode: '2d', reason: 'user', source: 'user' });
  });
  it('exports and capture links never switch, flag on or off', () => {
    for (const f of ['', '&f=lite-auto']) {
      expect(decide(`?export=1${f}`).mode).toBe('3d');
      expect(decide(`?cut=a${f}`).mode).toBe('3d');
      expect(decide(`?perf=1${f}`).mode).toBe('3d');
      expect(decide(`?clipAt=3${f}`).mode).toBe('3d');
    }
  });
});
