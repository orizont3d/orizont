import { describe, expect, it } from 'vitest';
import { ingest } from './ingest';
import type { IngestResult } from './types';

const enc = (s: string) => new TextEncoder().encode(s);
const ok = (r: IngestResult) => { if (!r.ok) throw new Error(`refused: ${JSON.stringify(r.issues)}`); return r.layer; };
const code = (r: IngestResult) => (r.ok ? 'ok' : r.issues[0].code);
const hostile = {
  entityBomb: '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]><kml><Placemark><name>&lol2;</name></Placemark></kml>',
};

describe('CSV', () => {
  it('finds lat / lon in any common spelling, with a comma, semicolon or tab, and a BOM', () => {
    for (const [d, text] of [[',', 'name,lat,lon,n\nA,46.77,23.59,3\nB,46.76,23.58,4'], [';', '﻿nume;Latitudine;Longitudine;n\nA;46,77;23,59;3\nB;46,76;23,58;4'], ['\t', 'name\tlatitude\tlongitude\nA\t46.77\t23.59\nB\t46.76\t23.58']]) {
      const l = ok(ingest(enc(text), 'p.csv'));
      expect(l.features, d).toHaveLength(2); expect(l.features[0].geometry.coordinates).toEqual([23.59, 46.77]);
    }
  });
  it('reads the decimal comma only where the delimiter is not a comma, and numbers as numbers', () => {
    const l = ok(ingest(enc('nume;lat;lon;valoare\nA;46,77;23,59;1,5\nB;46,76;23,58;2,5'), 'p.csv'));
    expect(l.features[0].properties.valoare).toBe(1.5);
    expect(l.fields.find((f) => f.name === 'valoare')?.type).toBe('number');
  });
  it('handles quotes, doubled quotes and a newline inside a quoted value', () => {
    const l = ok(ingest(enc('name,lat,lon\n"Cafe ""Z"", Cluj",46.77,23.59\n"two\nlines",46.7,23.5'), 'p.csv'));
    expect(l.features[0].properties.name).toBe('Cafe "Z", Cluj'); expect(l.features[1].properties.name).toBe('two\nlines');
  });
  it('reads a WKT column and skips rows without coordinates, counted', () => {
    const l = ok(ingest(enc('id,wkt\n1,"POLYGON((23 46, 24 46, 24 47, 23 46))"\n2,"POINT(23.5 46.5)"\n3,"garbage"'), 'p.csv'));
    expect(l.stats.kept).toBe(2); expect(l.geometry).toBe('mixed');
    expect(l.issues.find((i) => i.code === 'CSV_BAD_ROWS')?.n).toBe(1);
  });
  it('says what is missing when there are no coordinate columns (addresses are not converted)', () => {
    const r = ingest(enc('address,price\nStrada X 5,100\n'), 'p.csv');
    expect(r.ok ? '' : r.issues[0]).toMatchObject({ code: 'CSV_NO_COORDS', detail: 'address, price' });
  });
});

describe('GPX and KML', () => {
  it('reads waypoints, tracks and routes from GPX', () => {
    const gpx = '<?xml version="1.0"?><gpx version="1.1"><wpt lat="46.77" lon="23.59"><name>W &amp; 1</name></wpt><trk><name>T</name><trkseg><trkpt lat="46.7" lon="23.5"/><trkpt lat="46.8" lon="23.6"/></trkseg></trk></gpx>';
    const l = ok(ingest(enc(gpx), 'r.gpx'));
    expect(l.format).toBe('gpx'); expect(l.features.map((f) => f.geometry.type)).toEqual(['Point', 'LineString']); expect(l.features[0].properties.name).toBe('W & 1');
  });
  it('reads a KML (point, polygon with a hole, multigeometry, extended data) and strips the HTML of a description', () => {
    const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>
      <Placemark><name>P</name><description><![CDATA[<b>hi</b><script>alert(1)</script>]]></description><Point><coordinates>23.59,46.77,0</coordinates></Point></Placemark>
      <Placemark><name>Z</name><ExtendedData><Data name="rank"><value>3</value></Data></ExtendedData><Polygon><outerBoundaryIs><LinearRing><coordinates>23,46 24,46 24,47 23,46</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>23.2,46.2 23.4,46.2 23.4,46.4 23.2,46.2</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark>
      <NetworkLink><Link><href>http://evil.example/x.kml</href></Link></NetworkLink></Document></kml>`;
    const l = ok(ingest(enc(kml), 'k.kml'));
    expect(l.stats.kept).toBe(2); expect(l.features[0].properties.description).toBe('hi alert(1)'); expect(l.features[1].properties.rank).toBe('3');
    expect((l.features[1].geometry as { coordinates: unknown[] }).coordinates).toHaveLength(2);
    expect(JSON.stringify(l)).not.toContain('evil.example');
  });
  it('refuses an XML with a DTD / entities (billion laughs has nothing to expand)', () => {
    expect(code(ingest(enc(hostile.entityBomb), 'k.kml'))).toBe('XML_DOCTYPE');
  });
});
