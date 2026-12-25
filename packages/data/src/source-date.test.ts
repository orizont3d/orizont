// The label of a layer's date. The day a step RAN (`extracted`) is never called the day the OSM data is from.
import { describe, expect, it } from 'vitest';
import { dataDay, isOsmLayer, sourceDate, sourceDateText, type LayerManifest } from './manifest';

const osm = (extra: Partial<LayerManifest> = {}) => ({ source: 'OpenStreetMap (natural=tree)', license: 'ODbL-1.0', extracted: '2026-12-04T11:32:16Z', ...extra });
const ghsl = { source: 'JRC GHSL GHS-POP', license: 'CC BY 4.0', extracted: '2026-11-06T17:31:45Z' };

describe('sourceDate / sourceDateText', () => {
  it('an OSM layer with its data date says "OpenStreetMap data of", not the run date', () => {
    const d = sourceDate(osm({ osm_data_date: '2026-10-08' }), 'en');
    expect(d).toMatchObject({ kind: 'osm', iso: '2026-10-08' });
    expect(sourceDateText(d, 'en')).toBe('OpenStreetMap data of 8 Oct 2026');
    expect(sourceDateText(sourceDate(osm({ osm_data_date: '2026-10-08' }), 'ro'), 'ro')).toBe('Date OpenStreetMap din 8 oct. 2026');
    expect(sourceDateText(d, 'en', '', true)).toBe('OpenStreetMap data of 2026-10-08');
  });
  it('an OSM layer without it says "processed" with the run date', () => {
    const d = sourceDate(osm(), 'en');
    expect(d).toMatchObject({ kind: 'processed', iso: '2026-12-04' });
    expect(sourceDateText(d, 'en')).toBe('processed 4 Dec 2026');
    expect(sourceDateText(sourceDate(osm(), 'ro'), 'ro')).toBe('procesat 4 dec. 2026');
    expect(sourceDateText(d, 'en', 'extracted')).not.toMatch(/extracted/);
  });
  it('the data date wins and the run date is kept apart (both fields stay in the entry)', () => {
    const e = osm({ osm_data_date: '2026-10-08' });
    expect(e.extracted).toBe('2026-12-04T11:32:16Z');
    expect(sourceDate(e, 'en')?.iso).toBe('2026-10-08');
  });
  it('another layer keeps its own wording', () => {
    const d = sourceDate(ghsl, 'en');
    expect(d?.kind).toBe('plain');
    expect(sourceDateText(d, 'en', 'extracted')).toBe('extracted 6 Nov 2026');
    expect(sourceDateText(d, 'en')).toBe('6 Nov 2026');
  });
  it('null over wrong: no date, or one that is not a date, gives none', () => {
    expect(sourceDate(osm({ extracted: null }), 'en')).toBeNull();
    expect(sourceDate(osm({ extracted: 'not a date' }), 'en')).toBeNull();
    expect(sourceDate(osm({ osm_data_date: 'soon', extracted: null }), 'en')).toBeNull();
    expect(sourceDate(undefined, 'en')).toBeNull();
    expect(sourceDateText(null, 'en')).toBeNull();
  });
  it('dataDay: the day a legend may print a year from; none for a processed OSM layer', () => {
    expect(dataDay(osm({ osm_data_date: '2026-10-08' }), 'en')).toBe('2026-10-08');
    expect(dataDay(osm(), 'en')).toBeNull();
    expect(dataDay(ghsl, 'en')).toBe('2026-11-06');
  });
  it('isOsmLayer reads the source or the licence', () => {
    expect(isOsmLayer(osm())).toBe(true);
    expect(isOsmLayer({ source: 'NYC Open Data', license: 'ODbL-1.0 (names from OSM)' })).toBe(true);
    expect(isOsmLayer({ source: 'sensor.community', license: 'ODbL-1.0' })).toBe(false);
    expect(isOsmLayer(ghsl)).toBe(false);
  });
});
