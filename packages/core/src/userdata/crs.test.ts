// The EPSG code a file's text names.
import { describe, expect, it } from 'vitest';
import { epsgFromText } from './crs';

describe('epsgFromText', () => {
  it('reads a code, a URN, CRS84 and a WKT authority', () => {
    expect(epsgFromText(' 3844 ')).toBe(3844);
    expect(epsgFromText('EPSG:4326')).toBe(4326);
    expect(epsgFromText('urn:ogc:def:crs:EPSG::3857')).toBe(3857);
    expect(epsgFromText('http://www.opengis.net/def/crs/EPSG/0/4258')).toBe(4258);
    expect(epsgFromText('urn:ogc:def:crs:OGC:1.3:CRS84')).toBe(4326);
    expect(epsgFromText('GEOGCS["WGS 84",AUTHORITY["EPSG","4326"]]')).toBe(4326);
    expect(epsgFromText('GEOGCS["WGS 84",AUTHORITY["EPSG","4326"] ] ')).toBe(4326);
    expect(epsgFromText('AUTHORITY["EPSG","4326"]]]')).toBeNull();
    expect(epsgFromText('AUTHORITY["EPSG","4326"] x')).toBeNull();
  });

  it('stays fast on a long run of spaces after an authority', () => {
    const t0 = performance.now();
    expect(epsgFromText(`AUTHORITY["EPSG","4326"]${' '.repeat(100_000)}x`)).toBeNull();
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
