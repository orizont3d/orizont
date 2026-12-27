// The Romania-extract smoke: __fixtures__/loc-ro-smoke.json is written by pipeline/overture_smoke_fixture.py from OUR
// PMTiles of grid cell 1169 (22.5-23.75 E, 46.25-47.5 N; Overture 2026-11-18.0 + Urban Atlas BBH 2021 Cluj-Napoca +
// 3D-GloBFP tile 1169). Same files, same JSON: the numbers below are pinned, a rebuild that changes them is a data
// change to look at, not noise.
import { describe, expect, it } from 'vitest';
import smoke from './__fixtures__/loc-ro-smoke.json';
import { LOC_HEIGHT_ORDER, locHeight } from '@orizont3d/viewer/core/loc-buildings';
import { locBoundary, type DivisionFeature } from '@orizont3d/viewer/core/loc-boundary';

type Pt = { lonlat: [number, number]; buildings_n: number; h_src_n: Record<string, number>; samples: Record<string, Record<string, unknown>>; divisions: DivisionFeature[] };
const points = smoke.points as unknown as Record<string, Pt>;

describe('loc: Romania-extract smoke', () => {
  it('is the pinned extract', () => {
    expect(points['cluj-centre'].h_src_n).toEqual({ globfp: 328, l: 189, m: 3, ua: 2293, unknown: 202 });
    expect(points.gilau.h_src_n).toEqual({ globfp: 1465, l: 1, unknown: 79 });
    expect(points['between-villages'].buildings_n).toBe(0);
  });

  it('every building in the tiles has a step of the cascade, and the counts add up', () => {
    for (const p of Object.values(points)) {
      expect(Object.keys(p.h_src_n).every((k) => (LOC_HEIGHT_ORDER as readonly string[]).includes(k))).toBe(true);
      expect(Object.values(p.h_src_n).reduce((a, b) => a + b, 0)).toBe(p.buildings_n);
    }
  });

  it('labels each real sample with its own source; unknown has no h in the data and is drawn at 9 m', () => {
    const s = points['cluj-centre'].samples;
    expect(locHeight(s.m, 'en')).toMatchObject({ src: 'm', known: true, label: '25 m, OpenStreetMap height tag' });
    expect(locHeight(s.l, 'en')).toMatchObject({ src: 'l', known: true });
    expect(locHeight(s.ua, 'en')).toMatchObject({ src: 'ua', kind: 'modeled' });
    expect(locHeight(s.globfp, 'en', { ua: true, globfp: true })).toMatchObject({ src: 'globfp', kind: 'modeled' });
    // With the licence switch off (as committed) the real 3D-GloBFP sample is "9 m, unknown"
    expect(locHeight(s.globfp, 'en')).toMatchObject({ h: 9, known: false, src: 'unknown', label: 'height unknown, drawn at 9 m' });
    expect(s.unknown).not.toHaveProperty('h');
    expect(locHeight(s.unknown, 'en')).toMatchObject({ h: 9, known: false, label: 'height unknown, drawn at 9 m' });
  });

  it('finds the real boundary at each point (in Cluj county Overture has no locality polygons: the UAT is the smallest)', () => {
    const at = (k: string) => locBoundary(points[k].lonlat, points[k].divisions, null, 'en');
    expect(at('cluj-centre')).toMatchObject({ kind: 'admin', name: 'Cluj-Napoca', subtype: 'county', label: 'Cluj-Napoca, administrative unit (Overture divisions)' });
    expect(at('gilau')).toMatchObject({ kind: 'admin', name: 'Gilău' });
    expect(at('between-villages')).toMatchObject({ kind: 'admin', name: 'Almașu' });
  });

  it('outside the extract (no division there) it falls back to the named circle', () => {
    const b = locBoundary([28.65, 44.17], points['cluj-centre'].divisions, { name: 'Constanța' }, 'en');
    expect(b).toMatchObject({ kind: 'circle', name: 'Constanța', radiusM: 2000 });
  });
});
