import { describe, expect, it } from 'vitest';
import { drawnLayers, gibsGlobeUrl, liveCredit, liveImages, livePoints, onSphere, ramp, RADIUS, SHAPE, windLines, type LiveGlobe } from './live-globe-data';
import { latLngToVector3, vector3ToLatLng } from './utils/coordinates';
import type { GlobeLayerId } from '@orizont3d/viewer/core/global-layers';
import type { Quake } from '@orizont3d/viewer/core/quakes';

const q = (mag: number, depth = 10, daysBefore = 0): Quake => ({ id: `q${mag}`, mag, depth, place: 'x', time: 0, lng: 26.6, lat: 45.7, daysBefore });
const live = (on: GlobeLayerId[], over: Partial<LiveGlobe['draw']> = {}, quakes: Quake[] = []): LiveGlobe => ({
  draw: { on: new Set(on), imageryDay: '2026-12-23', sats: [], wind: [], aircraft: [], fires: [], air: [], ships: [], reducedMotion: false, ...over }, quakes });

describe('the live layers on the start globe: where they stand', () => {
  it('a point lands on the sphere where the globe puts its cities, at the radius asked, and reads back', () => {
    for (const [lat, lng] of [[46.77, 23.59], [-33.9, 18.4], [0, -180], [89, 0], [-45, 179.9]]) {
      const [x, y, z] = onSphere(lat, lng, RADIUS.points);
      expect(Math.hypot(x, y, z)).toBeCloseTo(RADIUS.points, 9);
      const v = latLngToVector3(lat, lng, RADIUS.points);
      expect([x, y, z].map((n) => Number(n.toFixed(9)))).toEqual([v.x, v.y, v.z].map((n) => Number(n.toFixed(9))));
      const back = vector3ToLatLng(x, y, z);
      expect(back.lat).toBeCloseTo(lat, 6);
      expect(((back.lng - lng + 540) % 360) - 180).toBeCloseTo(0, 6);
    }
  });
  it('the layers stand just above the Earth, the points over the lines over the pictures', () => {
    expect(RADIUS.imagery).toBeGreaterThan(1);
    expect(RADIUS.lights).toBeGreaterThan(RADIUS.imagery);
    expect(RADIUS.wind).toBeGreaterThan(RADIUS.lights);
    expect(RADIUS.points).toBeGreaterThan(RADIUS.wind);
    expect(RADIUS.points).toBeLessThan(1.03); // under the atmosphere's shell
  });
});

describe('the pictures over the Earth (NASA GIBS, EPSG:4326, one each)', () => {
  it('night lights: the Black Marble composite of its own date, the whole Earth in one equirectangular picture', () => {
    const u = new URL(gibsGlobeUrl('night-lights', '2026-12-23')!);
    expect(u.origin + u.pathname).toBe('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ REQUEST: 'GetMap', VERSION: '1.1.1', LAYERS: 'VIIRS_Black_Marble', SRS: 'EPSG:4326', BBOX: '-180,-90,180,90', WIDTH: '2048', HEIGHT: '1024', TIME: '2016-01-01' });
  });
  it('daily imagery: MODIS Terra of the day the global view asks for; no address for a day that is not one', () => {
    const u = new URL(gibsGlobeUrl('daily-imagery', '2026-12-23')!);
    expect(u.searchParams.get('LAYERS')).toBe('MODIS_Terra_CorrectedReflectance_TrueColor');
    expect(u.searchParams.get('TIME')).toBe('2026-12-23');
    expect(gibsGlobeUrl('daily-imagery', '')).toBeNull();
    expect(gibsGlobeUrl('daily-imagery', '23.12.2026')).toBeNull();
  });
  it('only the pictures switched on are asked for', () => {
    expect(liveImages(live(['quakes']))).toEqual([]);
    expect(liveImages(live(['night-lights'])).map((i) => i.layer)).toEqual(['night-lights']);
    expect(liveImages(live(['night-lights', 'daily-imagery'])).map((i) => i.layer).sort()).toEqual(['daily-imagery', 'night-lights']);
  });
});

describe('the shapes and colours of the map\'s layers', () => {
  it('quakes: rings, larger with the magnitude, lighter the shallower, fainter the older; none with the layer off', () => {
    const pts = livePoints(live(['quakes'], {}, [q(4.5, 10, 0), q(7, 300, 30)]));
    expect(pts.every((p) => p.shape === SHAPE.ring)).toBe(true);
    expect(pts[1].size).toBeGreaterThan(pts[0].size);
    expect(pts[1].alpha).toBeLessThan(pts[0].alpha);
    expect(pts[1].color).toBe('#00a3b0');
    expect(livePoints(live([], {}, [q(5)]))).toEqual([]);
  });
  it('aircraft: arrows along their track; ships diamonds; air squares; fires discs; the ISS white and larger', () => {
    const pts = livePoints(live(['aircraft', 'ships', 'air', 'fires', 'satellites'], {
      aircraft: [{ lat: 60, lng: 25, track: 90, altFt: 30000 }], ships: [{ lat: 60, lng: 24, cog: null, sog: null }], air: [{ lat: 45, lng: 26, pm25: 35, n: 4 }],
      fires: [{ lat: -10, lng: 20, frp: 50, conf: 'h', time: '' }],
      sats: [{ id: 25544, name: 'ISS', group: 'iss', line1: '', line2: '', epoch: new Date(0), lat: 10, lng: 10, altKm: 420 }, { id: 1, name: 'S', group: 'earth-obs', line1: '', line2: '', epoch: new Date(0), lat: 0, lng: 0, altKm: 700 }],
    }));
    const by = (l: GlobeLayerId) => pts.filter((p) => p.layer === l);
    expect(by('aircraft')[0]).toMatchObject({ shape: SHAPE.arrow, angle: 90, color: '#9be7ff' });
    expect(by('ships')[0]).toMatchObject({ shape: SHAPE.diamond, color: '#7dffb0' });
    expect(by('air')[0]).toMatchObject({ shape: SHAPE.square, color: '#7440d6' });
    expect(by('fires')[0]).toMatchObject({ shape: SHAPE.disc, color: '#ff5a1f' });
    const [iss, other] = by('satellites');
    expect(iss.color).toBe('#ffffff');
    expect(iss.size).toBeGreaterThan(other.size);
    // the map's order: air under the fires, the ships, the aircraft
    expect(pts.map((p) => p.layer).indexOf('air')).toBeLessThan(pts.map((p) => p.layer).indexOf('aircraft'));
  });
  it('the colour ramps of the map, held at their ends', () => {
    expect(ramp([[0, '#000000'], [10, '#ffffff']], 5)).toBe('#808080');
    expect(ramp([[0, '#000000'], [10, '#ffffff']], -3)).toBe('#000000');
    expect(ramp([[0, '#000000'], [10, '#ffffff']], 30)).toBe('#ffffff');
  });
  it('wind: lines toward where it blows, the stronger the longer, cut so they follow the Earth', () => {
    const l = live(['wind'], { wind: [{ lat: 0, lng: 0, speed: 10, dir: 270 }, { lat: 30, lng: 30, speed: 2, dir: 0 }] });
    const parts = windLines(l, 4);
    expect(parts).toHaveLength(8);
    // from the west (270): toward the east
    expect(parts[3].b[1]).toBeGreaterThan(parts[0].a[1]);
    const len = (i: number) => Math.hypot(parts[i * 4 + 3].b[0] - parts[i * 4].a[0], parts[i * 4 + 3].b[1] - parts[i * 4].a[1]);
    expect(len(0)).toBeGreaterThan(len(1));
    expect(windLines(live([], { wind: [{ lat: 0, lng: 0, speed: 10, dir: 270 }] }))).toEqual([]);
  });
});

describe('the credit line: a layer\'s source only while it is drawn', () => {
  it('on with nothing to draw: no credit; a picture only once it is in', () => {
    expect(drawnLayers(live(['quakes', 'wind', 'night-lights']))).toEqual([]);
    expect(liveCredit(drawnLayers(live(['quakes', 'wind', 'night-lights'])), 'en')).toBe('');
    expect(drawnLayers(live(['night-lights']), new Set(['night-lights']))).toEqual(['night-lights']);
    expect(drawnLayers(live([]), new Set(['night-lights']))).toEqual([]);
  });
  it('night lights, the quakes and the wind name their sources; off, they go', () => {
    const l = live(['night-lights', 'quakes', 'wind'], { wind: [{ lat: 0, lng: 0, speed: 5, dir: 90 }] }, [q(5)]);
    const ids = drawnLayers(l, new Set(['night-lights']));
    expect(ids).toEqual(['night-lights', 'quakes', 'wind']);
    const line = liveCredit(ids, 'en');
    expect(line).toMatch(/NASA Black Marble/);
    expect(line).toMatch(/USGS/);
    expect(line).toMatch(/Open-Meteo/);
    expect(liveCredit(drawnLayers(live(['quakes'], {}, [q(5)])), 'en')).not.toMatch(/Open-Meteo|Black Marble/);
    expect(drawnLayers(null)).toEqual([]);
  });
});
