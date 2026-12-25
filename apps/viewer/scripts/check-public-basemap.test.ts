// The check:public rule on the base map: a build made with VITE_BASEMAP_BASE carries the switch, no OpenFreeMap tile
// / glyph / sprite / relief address, and a CSP with our host instead of OpenFreeMap's. The pure part here;
// check-public-dist.mjs runs it on dist-public.
import { describe, expect, it } from 'vitest';
import { basemapProblems, localCheck } from './check-public-basemap-lib.mjs';

const BASE = 'https://tiles.example.invalid/planet/basemap/mirror/v1/';
const OWN = 'https://tiles.example.invalid';
const headers = (...o: string[]) => `/*\n  Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' ${o.join(' ')}; connect-src 'self' ${o.join(' ')}\n`;
const theme = 'basemap:{style:"https://tiles.openfreemap.org/styles/positron"}';
const registry = '{"url":"https://tiles.openfreemap.org/planet","sourceLayer":"building"}';

describe('check:public, the base map from our own copy', () => {
  it('without VITE_BASEMAP_BASE: FAIL, and the OpenFreeMap addresses are listed', () => {
    const r = basemapProblems({ 'assets/a.js': registry, _headers: headers('https://tiles.openfreemap.org') }, '');
    expect(r.mirrored).toBe(false);
    expect(r.skipped).toBeUndefined();
    expect(r.ofm).toEqual(['assets/a.js: https://tiles.openfreemap.org/planet']);
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toMatch(/VITE_BASEMAP_BASE is unset/);
    expect(basemapProblems({ 'assets/a.js': registry }, undefined).problems).toHaveLength(1);
  });
  it('without it and with the explicit local opt-out (OD_LOCAL_CHECK=1): a SKIP, never a PASS', () => {
    expect(basemapProblems({ 'assets/a.js': registry }, '', { local: true })).toEqual({ mirrored: false, skipped: true, ofm: ['assets/a.js: https://tiles.openfreemap.org/planet'], problems: [] });
    expect(localCheck({ OD_LOCAL_CHECK: '1' })).toBe(true);
    expect(localCheck({})).toBe(false);
    expect(localCheck({ OD_LOCAL_CHECK: 'true' })).toBe(false);
  });
  it('the opt-out does not weaken a build that sets VITE_BASEMAP_BASE', () => {
    expect(basemapProblems({ 'assets/a.js': theme, _headers: headers(OWN) }, BASE, { local: true }).problems).toHaveLength(1);
  });
  it('with it: PASS with the switch in a chunk, only style names left, our host in the CSP and OpenFreeMap out of it', () => {
    const files = { 'assets/a.js': `${theme};const e={VITE_BASEMAP_BASE:"${BASE}"}`, 'assets/g.js': registry.replace('https://tiles.openfreemap.org/planet', `${OWN}/planet/basemap/openfreemap/20261018/planet.pmtiles`), _headers: headers(OWN) };
    expect(basemapProblems(files, BASE)).toEqual({ mirrored: true, ofm: [], problems: [] });
  });
  it('with it: FAIL on the OpenFreeMap planet, glyphs, sprites or relief anywhere in the build', () => {
    for (const u of ['https://tiles.openfreemap.org/planet', 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', 'https://tiles.openfreemap.org/sprites/ofm_f384/ofm', 'https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png']) {
      const r = basemapProblems({ 'assets/a.js': `"${BASE}"`, 'x.json': `"${u}"`, _headers: headers(OWN) }, BASE);
      expect(r.problems).toEqual([`the build still points at the OpenFreeMap tile host: x.json: ${u}`]);
    }
  });
  it('with it: FAIL without the switch in a chunk, without our host in the CSP, with OpenFreeMap still in it, or on a non-https base', () => {
    expect(basemapProblems({ 'assets/a.js': theme, _headers: headers(OWN) }, BASE).problems).toEqual([`VITE_BASEMAP_BASE (${BASE}) is in no chunk: the switch is not in the build`]);
    expect(basemapProblems({ 'assets/a.js': `"${BASE}"`, _headers: headers() }, BASE).problems).toEqual([`${OWN} is not in _headers connect-src`, `${OWN} is not in _headers img-src`]);
    expect(basemapProblems({ 'assets/a.js': `"${BASE}"`, _headers: headers(OWN, 'https://tiles.openfreemap.org') }, BASE).problems).toEqual(['https://tiles.openfreemap.org is still in _headers connect-src', 'https://tiles.openfreemap.org is still in _headers img-src']);
    expect(basemapProblems({ 'assets/a.js': '"http://x.org/v1/"', _headers: headers('http://x.org') }, 'http://x.org/v1/').problems).toEqual(['VITE_BASEMAP_BASE is not an https url: http://x.org/v1/']);
  });
});
