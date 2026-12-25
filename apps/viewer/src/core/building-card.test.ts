import { describe, expect, it, vi } from 'vitest';
import { cardRows, roofInfo, footprintSource, heightInfo, osmEditUrl } from './building-card';
vi.mock('./globfp-flag', async (orig) => ({ ...(await orig<typeof import('./globfp-flag')>()), GLOBFP_FLAG: { enabled: true } }));

describe('what we know about one building (points 29, 83)', () => {
  it('says where the height comes from, and says so when there is none', () => {
    expect(heightInfo({ h: 99.24, h_src: 'm' }, 'en')).toEqual({ value: '99.2 m', source: 'measured', tier: 'A' });
    expect(heightInfo({ h: 12.8, h_src: 'l' }, 'ro').tier).toBe('C');
    expect(heightInfo({ h: 21, h_src: 'ua' }, 'en').source).toBe('Urban Atlas BBH 2021, block value');
    expect(heightInfo({ h: 7.4, h_src: 'globfp' }, 'en')).toEqual({ value: '7.4 m', source: '3D-GloBFP, modeled per building', tier: 'A' });
    expect(heightInfo({}, 'en')).toEqual({ value: 'no height information', source: 'unknown', tier: null });
  });

  it('names the footprint source and links the OSM editor at the place', () => {
    expect(footprintSource({ id: 'bin/1015859' }, 'en')).toContain('BIN 1015859');
    expect(footprintSource({ id: 'ov/x', fp: 'osm' }, 'en')).toBe('OpenStreetMap (ODbL)');
    expect(osmEditUrl(23.5895, 46.77)).toBe('https://www.openstreetmap.org/edit#map=20/46.770000/23.589500');
  });

  it('lists only what is known, the height always', () => {
    const rows = cardRows({ id: 'ov/x', fp: 'osm', addr: 'Strada George Barițiu 2', kind: 'public', fp_ha: 0.065 }, 'en');
    expect(rows.map((r) => r[0])).toEqual(['address', 'kind', 'height', 'height source', 'roof', 'footprint', 'footprint source']);
    expect(rows[2][1]).toBe('no height information');
    expect(rows[4][1]).toBe('unknown (no roof:shape in OSM)');
    expect(rows[5][1]).toBe('650 m²');
  });
  it('says what the roof is, how high and from where, or what is not drawn', () => {
    expect(roofInfo({ roof: 'gabled', roof_h: 2.87, roof_src: 'est' }, 'ro')).toBe('gabled (OSM), 2.9 m, înălțimea estimată din lățime (panta 30°)');
    expect(roofInfo({ roof: 'hipped', roof_h: 4, roof_src: 'm' }, 'en')).toBe('hipped (OSM), 4 m, measured height');
    expect(roofInfo({ roof: 'onion', roof_h: 6, roof_src: 'est' }, 'en')).toContain('drawn as a dome');
    expect(roofInfo({ roof: 'crosspitched' }, 'en')).toBe('crosspitched (OSM), drawn flat');
    expect(roofInfo({ roof: 'flat' }, 'ro')).toBe('plat (OSM)');
    expect(roofInfo({ roof: 'gabled', roof_h: null }, 'en')).toContain('not drawn');
    const rows = cardRows({ id: 'bin/1', h: 30, h_src: 'm', colour: '#ffffff', roof_colour: '#c1675e', parts: 1 }, 'en');
    expect(rows.find((r) => r[0] === 'colours (OSM)')?.[1]).toBe('facade #ffffff, roof #c1675e');
    expect(rows.find((r) => r[0] === 'parts')?.[1]).toContain('building:part');
    expect(cardRows({ material: 'brick', roof_material: 'tiles' }, 'ro').find((r) => r[0] === 'materiale (OSM)')?.[1]).toBe('fațadă brick, acoperiș tiles');
  });
});

describe('the height in people', () => {
  it('counts 1.75 m people in the real height', async () => {
    const { peopleTall } = await import('./building-card');
    expect(peopleTall(45, 'en')).toBe('26 people standing on each other (1.75 m each)');
    expect(peopleTall(1, 'ro')).toBe('1 om unul peste altul (1,75 m de om)');
  });
});
