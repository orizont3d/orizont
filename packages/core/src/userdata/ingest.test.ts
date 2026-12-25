// The reader of the public core. GeoJSON, CSV with coordinates, GPX and KML open in WGS 84; nothing is
// reprojected (a projected file is refused with a sentence, never moved), a zip is refused, the limits hold.
import { describe, expect, it } from 'vitest';
import { ingest } from './ingest';
import { describe as say, FREE_WORDS } from './messages';
import { LIMITS } from './limits';
import type { IngestResult } from './types';

const enc = (s: string) => new TextEncoder().encode(s);
const code = (r: IngestResult) => (r.ok ? 'ok' : r.issues[0].code);
const fc = (coords: number[][], crs?: string) => JSON.stringify({ type: 'FeatureCollection', ...(crs ? { crs: { type: 'name', properties: { name: crs } } } : {}), features: coords.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { name: `p${i}`, n: i } })) });

describe('the reader (public core)', () => {
  it('opens GeoJSON, CSV, GPX and KML in longitude / latitude', () => {
    const g = ingest(enc(fc([[23.59, 46.77], [23.6, 46.78]])), 'mine.geojson');
    expect(g.ok && g.layer.stats.kept).toBe(2);
    expect(g.ok && g.layer.crs.epsg).toBe(4326);
    const c = ingest(enc('name,lat,lon\na,46.77,23.59\nb,46.78,23.6\n'), 'mine.csv');
    expect(c.ok && [c.layer.format, c.layer.stats.kept]).toEqual(['csv', 2]);
    const gpx = ingest(enc('<?xml version="1.0"?><gpx version="1.1" creator="x"><wpt lat="46.77" lon="23.59"><name>a</name></wpt></gpx>'), 'walk.gpx');
    expect(code(gpx)).toBe('ok');
    const kml = ingest(enc('<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>a</name><Point><coordinates>23.59,46.77</coordinates></Point></Placemark></kml>'), 'p.kml');
    expect(code(kml)).toBe('ok');
  });
  it('reprojects nothing: a declared projected system or metres without a system are refused, never moved', () => {
    const s70 = ingest(enc(fc([[392000, 586000]], 'urn:ogc:def:crs:EPSG::3844')), 'cad.geojson');
    expect(s70.ok ? null : s70.issues[0]).toMatchObject({ code: 'CRS_NOT_HERE', detail: 'EPSG:3844' });
    const bare = ingest(enc(fc([[392000, 586000]])), 'cad.geojson');
    expect(bare.ok ? null : bare.issues[0]).toMatchObject({ code: 'CRS_NOT_HERE', detail: 'stereo70' });
    const merc = ingest(enc(fc([[2626000, 5900000]], 'EPSG:3857')), 'm.geojson');
    expect(code(merc)).toBe('CRS_NOT_HERE');
    expect(say({ code: 'CRS_NOT_HERE', level: 'error', detail: 'EPSG:3844' }, 'en')).toMatch(/not available here, so nothing was moved\. Save the file in WGS 84 \(EPSG:4326\)/);
    expect(say({ code: 'CRS_NOT_HERE', level: 'error', detail: 'stereo70' }, 'ro')).toMatch(/Stereo 70.*WGS 84 \(EPSG:4326\)/);
  });
  it('ETRS89 longitude / latitude opens as it is', () => {
    expect(code(ingest(enc(fc([[23.59, 46.77]], 'EPSG:4258')), 'e.geojson'))).toBe('ok');
  });
  it('refuses a zip or a KMZ with its own sentence, and a GeoPackage as before', () => {
    const zip = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]);
    expect(ingest(zip, 'shapes.zip').ok ? null : ingest(zip, 'shapes.zip')).toMatchObject({ issues: [{ code: 'FORMAT_NOT_HERE', detail: 'zip' }] });
    expect(ingest(zip, 'p.kmz').ok ? null : ingest(zip, 'p.kmz')).toMatchObject({ issues: [{ code: 'FORMAT_NOT_HERE', detail: 'kmz' }] });
    expect(say({ code: 'FORMAT_NOT_HERE', level: 'error', detail: 'zip' }, 'en')).toBe('A zip file cannot be opened here. Unzip it and open the GeoJSON, CSV or GPX file inside, saved in WGS 84 longitude / latitude.');
    const gpkg = ingest(new Uint8Array([...enc('SQLite format 3\0'), 1, 2, 3]), 'x.gpkg');
    expect(gpkg.ok ? null : gpkg.issues[0]).toMatchObject({ code: 'UNSUPPORTED_FORMAT', detail: 'GeoPackage' });
    expect(say({ code: 'UNSUPPORTED_FORMAT', level: 'error', detail: 'GeoPackage' }, 'en')).toBe('GeoPackage is not supported yet. Export it as GeoJSON (ogr2ogr -f GeoJSON out.geojson in).');
    expect(say({ code: 'EXTENSION', level: 'error', detail: 'shp' }, 'en')).toBe('Files of type .shp are not accepted. Use GeoJSON, CSV or GPX.');
    expect(FREE_WORDS.known).toBe('4258 (ETRS89 (lon / lat)), 4326 (WGS 84)');
  });
  it('holds the limits: size and number of features', () => {
    expect(code(ingest(enc(fc([[23.59, 46.77]])), 'a.geojson', { limits: { fileBytes: 10 } }))).toBe('TOO_BIG');
    expect(code(ingest(enc(fc([[23.59, 46.77], [23.6, 46.7], [23.61, 46.71]])), 'a.geojson', { limits: { features: 2 } }))).toBe('TOO_MANY');
    expect(LIMITS.fileBytes).toBe(50 * 1024 * 1024);
    expect(LIMITS.features).toBe(250_000);
  });
  it('never throws on hostile input: a script, an HTML page, an XML entity', () => {
    expect(code(ingest(enc('alert(1)'), 'x.js'))).toBe('EXTENSION');
    expect(code(ingest(enc('<html><body>x</body></html>'), 'x.geojson'))).not.toBe('ok');
    expect(code(ingest(enc('<?xml version="1.0"?><!DOCTYPE kml [<!ENTITY x "y">]><kml><Placemark/></kml>'), 'x.kml'))).toBe('XML_DOCTYPE');
  });
});
