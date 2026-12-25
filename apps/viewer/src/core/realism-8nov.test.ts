// The tone curve, the green suppression, the day sky and the ground tones; all off by default.
import { describe, expect, it } from 'vitest';
import { agx, suppressGreenMatrix, toneFilterId, toneFilterMarkup, toneOf, toneOn, toneTable } from './tone';
import { GRADE, gradeFilter, gradeLutFilter, gradeOn } from './grade';
import { daySky, twilightSky } from './twilight-sky';
import { GROUND_TONES, groundTonesLook, landcoverColour } from './ground-tones';
import { parseHex } from './color';

const AGX = { ...GRADE, tone: 'agx' as const, toneExposure: 1.4, toneMix: 0.6 };

describe('the tone curve (AgX, three r186) and the green suppression', () => {
  it('is off by default: the grade unchanged', () => {
    expect(GRADE.tone).toBe(''); expect(GRADE.suppressGreen).toBe(0);
    expect(toneOn(GRADE)).toBe(false); expect(gradeOn(GRADE)).toBe(false);
    expect(gradeFilter(GRADE)).toBe(''); expect(gradeLutFilter(GRADE)).toBe('');
    expect(toneOf(0.37, GRADE)).toBe(0.37);
  });
  it('AgX: black stays near black, white rolls off under 1, monotonic', () => {
    expect(agx(0)).toBeLessThan(0.001);
    expect(agx(1)).toBeGreaterThan(0.5); expect(agx(1)).toBeLessThan(0.7); // linear: ~0.79 in sRGB
    const t = toneTable(AGX);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1]);
    expect(t[0]).toBeLessThan(0.02);
    // The day preset: mid grey a little lifted, white compressed to ~0.9 (photographic, not a filter).
    expect(toneOf(0.5, AGX)).toBeGreaterThan(0.5); expect(toneOf(0.5, AGX)).toBeLessThan(0.6);
    expect(toneOf(1, AGX)).toBeGreaterThan(0.85); expect(toneOf(1, AGX)).toBeLessThan(0.95);
  });
  it('suppressGreen pulls only green towards the luma (Rec. 709 weights sum to 1)', () => {
    const m = suppressGreenMatrix(0.15);
    expect(m.slice(5, 8).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(m.slice(0, 5)).toEqual([1, 0, 0, 0, 0]); expect(m.slice(10, 15)).toEqual([0, 0, 1, 0, 0]);
    expect(suppressGreenMatrix(0)).toEqual([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
  });
  it('one filter element per set of values, in sRGB, with the table and the matrix', () => {
    const g = { ...AGX, suppressGreen: 0.15 };
    expect(toneFilterId(g)).toBe('od-tone-agx-140-60-15');
    const mk = toneFilterMarkup(g);
    expect(mk).toContain('color-interpolation-filters="sRGB"'); expect(mk).toContain('feComponentTransfer'); expect(mk).toContain('feColorMatrix');
  });
});

describe('the day sky from the real Sun (fx.twilightSky full)', () => {
  const lum = (h: string) => { const [r, g, b] = parseHex(h)!; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  it('the zenith deeper than the horizon; the horizon warm at sunset, cool by day', () => {
    for (const a of [0, 3, 8, 15, 22, 40]) { const s = daySky(a); expect(lum(s.zenith)).toBeLessThan(lum(s.horizon)); }
    const [r0, , b0] = parseHex(daySky(2).horizon)!; expect(r0).toBeGreaterThan(b0);
    const [r1, , b1] = parseHex(daySky(22).horizon)!; expect(b1).toBeGreaterThan(r1);
  });
  it('meets the twilight sky at the horizon side: twilight below 0, day at and above', () => {
    expect(twilightSky(-1)).not.toBeNull(); expect(twilightSky(0)).toBeNull();
    expect(daySky(-5)).toEqual(daySky(0)); expect(daySky(90)).toEqual(daySky(60));
  });
});

describe('the ground tones from OSM land cover (fx.groundTones)', () => {
  it('is off by default and merges a step\'s values', () => {
    expect(GROUND_TONES.enabled).toBe(false);
    expect(groundTonesLook({ fx: { groundTones: { enabled: true, wood: '#000000' } } }).wood).toBe('#000000');
    expect(groundTonesLook({}).enabled).toBe(false);
  });
  it('wood darker than grass, fields lighter than wood (natural, not a palette of flags)', () => {
    const lum = (h: string) => { const [r, g, b] = parseHex(h)!; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    expect(lum(GROUND_TONES.wood)).toBeLessThan(lum(GROUND_TONES.grass));
    expect(lum(GROUND_TONES.farmland)).toBeGreaterThan(lum(GROUND_TONES.wood));
    expect(landcoverColour(GROUND_TONES)[0]).toBe('match');
  });
});
