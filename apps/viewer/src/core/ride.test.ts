import { describe, expect, it } from 'vitest';
import { aheadOf, at, bearing, elevationProfile, makeTrack, nextStage, parseGpx, stops, videoAction } from './ride';

const gpx = `<gpx><trk><trkseg>
<trkpt lat="46.3790" lon="23.5600"><ele>420</ele><time>2026-10-15T10:00:00Z</time></trkpt>
<trkpt lat="46.3790" lon="23.5700"><ele>440</ele><time>2026-10-15T10:01:00Z</time></trkpt>
<trkpt lat="46.3790" lon="23.5700"><ele>440</ele><time>2026-10-15T10:02:00Z</time></trkpt>
<trkpt lat="46.3890" lon="23.5700"><ele>480</ele><time>2026-10-15T10:03:00Z</time></trkpt>
</trkseg></trk></gpx>`;

describe('the ride along a route', () => {
  const track = makeTrack(parseGpx(gpx));
  it('reads a GPX with times from the first fix', () => {
    expect(track.points.map((p) => p.t)).toEqual([0, 60, 120, 180]);
    expect(track.total).toBeGreaterThan(1800);
  });
  it('moves with the time and stays put while the rider stops', () => {
    const a = at(track, 30);
    expect(a.lng).toBeCloseTo(23.565, 5);
    expect(a.ele).toBeCloseTo(430, 5);
    expect(at(track, 90).d).toBeCloseTo(at(track, 60).d, 5);
    expect(at(track, 999).lat).toBeCloseTo(46.389, 5);
  });
  it('looks ahead along the route', () => {
    const d = at(track, 50).d;
    expect(bearing(at(track, 50), aheadOf(track, d, 100))).toBeCloseTo(90, 0);
    expect(bearing(at(track, 150), aheadOf(track, at(track, 150).d, 200))).toBeCloseTo(0, 0);
  });
  it('tells a seek from drift, and never corrects while buffering', () => {
    expect(videoAction({ target: 50, lastTarget: 10, position: 10, playing: true, buffering: true, sinceLastFix: 0 })).toBe('seek');
    expect(videoAction({ target: 10.02, lastTarget: 10, position: 9, playing: true, buffering: true, sinceLastFix: 5 })).toBe('none');
    expect(videoAction({ target: 10.02, lastTarget: 10, position: 9, playing: true, buffering: false, sinceLastFix: 5 })).toBe('correct');
    expect(videoAction({ target: 10.02, lastTarget: 10, position: 9, playing: true, buffering: false, sinceLastFix: 0.3 })).toBe('none');
    expect(videoAction({ target: 10.02, lastTarget: 10, position: 9.8, playing: true, buffering: false, sinceLastFix: 5 })).toBe('none');
    expect(videoAction({ target: 10, lastTarget: 10, position: 9.5, playing: false, buffering: false, sinceLastFix: 0 })).toBe('seek');
  });
  it('keeps the stage as one value and pins the clock with a film on screen', () => {
    expect(nextStage('map', 'toggle-sphere', true)).toEqual({ stage: 'sphere', pinRate: true });
    expect(nextStage('sphere', 'toggle-split', true)).toEqual({ stage: 'split', pinRate: true });
    expect(nextStage('split', 'close', true)).toEqual({ stage: 'map', pinRate: false });
    expect(nextStage('map', 'toggle-sphere', false)).toEqual({ stage: 'map', pinRate: false });
  });
});

describe('routes from Google Timeline and films from Insta360', async () => {
  const { parseTimeline, insta360Start } = await import('./ride');
  it('reads the on-device Timeline export and the old Records.json, one day window, sorted', () => {
    const tl = { semanticSegments: [{ timelinePath: [
      { point: '46.3790°, 23.5600°', time: '2026-07-31T17:20:00.000+03:00' },
      { point: '46.3800°, 23.5700°', time: '2026-07-31T17:18:00.000+03:00' },
      { point: '45.0000°, 22.0000°', time: '2026-07-30T10:00:00.000+03:00' },
    ] }] };
    const from = Date.parse('2026-07-31T00:00:00+03:00'), to = Date.parse('2026-07-31T23:59:59+03:00');
    const pts = parseTimeline(tl, from, to);
    expect(pts.map((p) => p.t)).toEqual([0, 120]);
    expect(pts[0].lng).toBeCloseTo(23.57, 5);
    const old = { locations: [{ latitudeE7: 463790000, longitudeE7: 235600000, timestamp: '2026-07-31T14:20:00Z' }] };
    expect(parseTimeline(old, from, to)).toHaveLength(1);
  });
  it('reads the start of an Insta360 recording from its name', () => {
    expect(insta360Start('VID_20260731_171708_00_031.insv')).toEqual({ date: '2026-07-31', time: '17:17:08' });
    expect(insta360Start('clip.mp4')).toBeNull();
  });
});

describe('the profile and the stops', () => {
  // About 111 m per 0.001 degree of latitude, northwards.
  const pt = (k: number, t: number, ele: number | null) => ({ lng: 23.6, lat: 46.77 + k * 0.001, ele, t });

  it('the elevation along the route, evenly spaced, null where the fixes have none', () => {
    const tr = makeTrack([pt(0, 0, 400), pt(1, 30, 420), pt(2, 60, null), pt(3, 90, 450)]);
    const prof = elevationProfile(tr, 6);
    expect(prof).toHaveLength(7);
    expect(prof[0]).toEqual({ d: 0, ele: 400 });
    expect(prof[1].ele).toBeCloseTo(410, 0);
    expect(prof[3].ele).toBeNull();
    expect(prof[6].d).toBeCloseTo(tr.total, 6);
    expect(elevationProfile(makeTrack([]))).toEqual([]);
  });

  it('a stop: under 1 m/s for a minute or more, where and when it began; a short pause is not one', () => {
    const tr = makeTrack([pt(0, 0, null), pt(1, 30, null), pt(1, 100, null), pt(2, 130, null), pt(2, 150, null), pt(3, 180, null)]);
    const s = stops(tr);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ t: 30, seconds: 70 });
    expect(s[0].d).toBeCloseTo(tr.dist[1], 6);
  });

  it('a route at a steady speed has no stops; a stop at the very end counts', () => {
    expect(stops(makeTrack([pt(0, 0, null), pt(1, 30, null), pt(2, 60, null)]))).toEqual([]);
    expect(stops(makeTrack([pt(0, 0, null), pt(1, 30, null), pt(1, 200, null)]))).toHaveLength(1);
  });
});
