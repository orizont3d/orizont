import { beforeEach, describe, expect, it } from 'vitest';
import { loadViews, MAX_VIEWS, storeViews, withView } from './saved-views';

describe('saved views', () => {
  const cam = (i: number) => ({ lng: 23.5 + i / 1000, lat: 46.7, zoom: 14, bearing: 0, pitch: 45 });
  beforeEach(() => { try { localStorage.clear(); } catch { /* no storage in this environment */ } });
  it('adds rounded views, keeps the newest eight, ignores a repeat', () => {
    let v = withView([], { lng: 23.123456789, lat: 46.7, zoom: 14.123, bearing: 12.6, pitch: 45.2 });
    expect(v[0]).toEqual({ lng: 23.12346, lat: 46.7, zoom: 14.12, bearing: 13, pitch: 45 });
    expect(withView(v, v[0])).toBe(v);
    for (let i = 0; i < 10; i++) v = withView(v, cam(i));
    expect(v).toHaveLength(MAX_VIEWS);
    expect(v[MAX_VIEWS - 1].lng).toBeCloseTo(23.509);
  });
  it('reads back what it stored, empty when nothing or broken', () => {
    expect(loadViews('x')).toEqual([]);
    storeViews('x', [cam(1)]);
    if (typeof localStorage !== 'undefined') expect(loadViews('x')).toEqual([cam(1)]);
  });
});
