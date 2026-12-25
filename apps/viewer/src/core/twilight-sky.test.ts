import { describe, expect, it } from 'vitest';
import { twilightOf, twilightSky } from './twilight-sky';

describe('the twilight sky from the real sun', () => {
  it('names the twilight from the depth below the horizon', () => {
    expect(twilightOf(5)).toBe('day');
    expect(twilightOf(-3)).toBe('civil');
    expect(twilightOf(-9)).toBe('nautical');
    expect(twilightOf(-15)).toBe('astronomical');
    expect(twilightOf(-20)).toBe('night');
  });

  it('is teal-blue over deep blue at civil twilight and darkens with depth', () => {
    expect(twilightSky(2)).toBeNull();
    expect(twilightSky(-3)).toEqual({ horizon: '#2d4954', zenith: '#16334d' });
    const lum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
    expect(lum(twilightSky(-10)!.horizon)).toBeLessThan(lum(twilightSky(-4)!.horizon));
    expect(twilightSky(-30)).toEqual(twilightSky(-18));
  });
});
