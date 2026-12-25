// Gaussian splats of monuments: the file format picks the loader; a monument enters only when its author's work
// is in the public domain (freedom of panorama is narrow in Romania for commercial use) or with a written permission.
import { describe, expect, it } from 'vitest';
import { publicDomainYear, splatAllowed, splatFormat, splatsToLoad, upright, backToFront, splatFromQuery } from './splats';

describe('splatFormat', () => {
  it('reads the format from the file name, ignoring the query and the case', () => {
    expect(splatFormat('data/cluj/splats/matei.spz')).toBe('spz');
    expect(splatFormat('https://x/a.SPLAT?v=2')).toBe('splat');
    expect(splatFormat('a.ply')).toBe('ply');
    expect(splatFormat('a.ksplat')).toBe('ksplat');
    expect(splatFormat('a.glb')).toBeNull();
    expect(splatFormat('noext')).toBeNull();
  });
});

describe('publicDomainYear / splatAllowed', () => {
  it('a work enters the public domain on 1 January, 71 years after its author died', () => {
    expect(publicDomainYear(1903)).toBe(1974);
  });
  it('allowed when the author died more than 70 years ago, or with a permission; unknown authors are not', () => {
    const at = new Date('2026-10-16T00:00:00Z');
    expect(splatAllowed({ authorDied: 1903 }, at)).toBe(true);
    expect(splatAllowed({ authorDied: 1955 }, at)).toBe(true);
    expect(splatAllowed({ authorDied: 1956 }, at)).toBe(false);
    expect(splatAllowed({ authorDied: 1990, permission: 'email from the author\'s heirs, 2026-10-20' }, at)).toBe(true);
    expect(splatAllowed({}, at)).toBe(false);
  });
});

describe('splatsToLoad', () => {
  const e = (id: string, lon: number, lat: number) => ({ id, lon, lat });
  const bounds: [number, number, number, number] = [23.5, 46.7, 23.7, 46.8];
  it('only from zoom 15, only inside the view, nearest to the centre first, at most `max`', () => {
    const list = [e('far', 23.69, 46.79), e('near', 23.601, 46.751), e('out', 24, 46.75), e('mid', 23.62, 46.76)];
    expect(splatsToLoad(list, bounds, [23.6, 46.75], 14.9, 2)).toEqual([]);
    expect(splatsToLoad(list, bounds, [23.6, 46.75], 16, 2)).toEqual(['near', 'mid']);
    expect(splatsToLoad(list, bounds, [23.6, 46.75], 16, 5)).toEqual(['near', 'mid', 'far']);
  });
});

describe('upright', () => {
  it('turns a capture\'s axes into east, north, up; every option is a proper rotation', () => {
    expect(upright('z', [1, 2, 3])).toEqual([1, 2, 3]);
    expect(upright('-y', [1, 2, 3])).toEqual([1, 3, -2]);
    expect(upright('y', [1, 2, 3])).toEqual([1, -3, 2]);
  });
});

describe('backToFront', () => {
  it('orders the farthest first, keeps ties stable, handles equal depths', () => {
    expect([...backToFront(new Float32Array([2, 9, 5, 9]))]).toEqual([1, 3, 2, 0]);
    expect([...backToFront(new Float32Array([1, 1, 1]))]).toEqual([0, 1, 2]);
  });
});

describe('splatFromQuery', () => {
  it('drops a web capture at a point, COLMAP axes unless told; anything else is ignored', () => {
    expect(splatFromQuery('?splat=https://x.org/a.spz&at=23.589,46.7697')).toMatchObject({ id: 'link-preview', lon: 23.589, lat: 46.7697, url: 'https://x.org/a.spz', pose: { up: '-y' } });
    expect(splatFromQuery('?splat=https://x.org/a.ply&at=1,2&up=z')?.pose?.up).toBe('z');
    expect(splatFromQuery('?splat=https://x.org/a.glb&at=1,2')).toBeNull();
    expect(splatFromQuery('?splat=javascript:alert(1).spz&at=1,2')).toBeNull();
    expect(splatFromQuery('?splat=https://x.org/a.spz')).toBeNull();
  });
});
