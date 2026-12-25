import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import { drawClujSlide, mercatorArea, outlineOf, slideLat, slideTo, type ClujSlideFx, type Outline } from './cluj-slide';

function fakeCtx() {
  const calls: string[] = [];
  const g = new Proxy({} as Record<string, unknown>, {
    get(t, p: string) {
      if (p === 'measureText') return (s: string) => ({ width: s.length * 8 });
      if (p in t) return t[p];
      return () => { calls.push(p); };
    },
    set(t, p: string, v) { t[p] = v; return true; },
  });
  return { g: g as never, calls };
}

const T = (en: string, ro = en) => ({ en, ro });
const FX: ClujSlideFx = {
  src: 'data/cluj-napoca/uat-outline-ancpi.geojson', at: 0.3, to: 4.6, moveAt: 1, moveTo: 3, magnify: 30,
  title: T('Cluj-Napoca slid to the Equator'), enlarged: T('Mercator; outline enlarged ×{magnify}'),
  startLabel: T('{urban-expansion.cluj_mercator_km2} km² on the map'), endLabel: T('{urban-expansion.cluj_area_km2} km² at the Equator'),
  factorLabel: T('×{urban-expansion.mercator_factor_cluj} in area'), equatorLabel: T('Equator'),
};
const MAN = { 'urban-expansion': { stats: { cluj_area_km2: 174.876, cluj_mercator_km2: 372.794, mercator_factor_cluj: 2.13 } } } as unknown as Manifest;
const COLORS = { ui: 'sans-serif', text: '#000', secondary: '#333', accent: '#a0522d' };
// a square of about 15 x 15 km at Cluj-Napoca's latitude
const SQUARE = outlineOf({ features: [{ geometry: { type: 'Polygon', coordinates: [[[23.49, 46.72], [23.69, 46.72], [23.69, 46.82], [23.49, 46.82], [23.49, 46.72]]] } }] })!;
const DRAWS = ['stroke', 'fill', 'fillRect', 'strokeRect', 'fillText'];

const ratio = (o: Outline) => mercatorArea(slideTo(o, o.centre[1])) / mercatorArea(slideTo(o, 0));

describe('the outline sliding on Mercator', () => {
  it('keeps its place at the start and lands on the Equator', () => {
    expect(slideLat(46.77, 0.5, 1, 3)).toBe(46.77); expect(slideLat(46.77, 3.2, 1, 3)).toBe(0);
    const r = slideTo(SQUARE, SQUARE.centre[1])[0];
    expect(r[0][0]).toBeCloseTo(23.49, 9); expect(r[0][1]).toBeCloseTo(46.72, 9);
  });
  it('shrinks in drawn area by 1 / cos^2 of its latitude (the shape kept on the ground)', () => {
    const c = Math.cos((SQUARE.centre[1] * Math.PI) / 180);
    expect(ratio(SQUARE)).toBeCloseTo(1 / c ** 2, 2);
  });
  it('moved by latitude alone (no width kept on the ground) would shrink by 1 / cos only: the reason for slideTo', () => {
    const shifted = [[[23.49, -0.05], [23.69, -0.05], [23.69, 0.05], [23.49, 0.05], [23.49, -0.05]]] as [number, number][][];
    const naive = mercatorArea(slideTo(SQUARE, SQUARE.centre[1])) / mercatorArea(shifted);
    expect(naive).toBeCloseTo(1 / Math.cos((SQUARE.centre[1] * Math.PI) / 180), 2);
  });
  it('gives the manifest ratio (cluj_mercator_km2 / cluj_area_km2) within 1 % on a test square', () => {
    expect(Math.abs(ratio(SQUARE) / (372.794 / 174.876) - 1)).toBeLessThan(0.01);
  });
  const f = new URL('../../../../../data/cluj-napoca/uat-outline-ancpi.geojson', import.meta.url), m = new URL('../../../../../data/cluj-napoca/manifest.json', import.meta.url);
  it.skipIf(!existsSync(f) || !existsSync(m))('the ANCPI outline gives the manifest ratio and mercator_factor_cluj within 1 %', () => {
    const o = outlineOf(JSON.parse(readFileSync(f, 'utf8')))!;
    const s = JSON.parse(readFileSync(m, 'utf8'))['urban-expansion'].stats;
    expect(Math.abs(ratio(o) / (s.cluj_mercator_km2 / s.cluj_area_km2) - 1)).toBeLessThan(0.01);
    expect(Math.abs(ratio(o) / s.mercator_factor_cluj - 1)).toBeLessThan(0.01);
  });
});

describe('the drawing', () => {
  it('draws the card while it shows', () => {
    const { g, calls } = fakeCtx();
    expect(drawClujSlide(g, 1920, 1080, '16x9', FX, 2, 5, SQUARE, MAN, 'en', COLORS)).not.toBeNull();
    expect(calls.some((c) => DRAWS.includes(c))).toBe(true);
    for (const fmt of ['4x5', '9x16'] as const) expect(drawClujSlide(fakeCtx().g, 1080, fmt === '4x5' ? 1350 : 1920, fmt, FX, 2, 5, SQUARE, MAN, 'en', COLORS)).not.toBeNull();
  });
  it('draws nothing when a key is missing (null over wrong) or without its outline', () => {
    for (const k of ['cluj_area_km2', 'cluj_mercator_km2', 'mercator_factor_cluj']) {
      const man = JSON.parse(JSON.stringify(MAN)); delete man['urban-expansion'].stats[k];
      const { g, calls } = fakeCtx();
      expect(drawClujSlide(g, 1920, 1080, '16x9', FX, 2, 5, SQUARE, man, 'en', COLORS)).toBeNull();
      expect(calls.some((c) => DRAWS.includes(c))).toBe(false);
    }
    expect(drawClujSlide(fakeCtx().g, 1920, 1080, '16x9', FX, 2, 5, null, MAN, 'en', COLORS)).toBeNull();
  });
});
