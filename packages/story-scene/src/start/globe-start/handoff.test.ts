import { describe, expect, it } from 'vitest';
import { handoffView } from './start-view';
import { mapGlobeOutlinePx, sphereOutlinePx } from '@orizont3d/viewer/core/handoff';

describe('the start globe hands its view to the map', () => {
  it('centres the map on the city, north up, at the zoom whose globe outline is the same size', () => {
    const v = handoffView({ id: 'x', lng: 23.59, lat: 0 }, 3, 1000);
    expect(v).toMatchObject({ lng: 23.59, lat: 0, bearing: 0, pitch: 0 });
    // Seen from 3 radii in a 60 degree view the globe is ~306 px in radius on 1000 px; MapLibre's outline, seen in its
    // own perspective, the same.
    expect(mapGlobeOutlinePx(v.zoom, 1000, 0) / sphereOutlinePx(3, 1000, 60)).toBeCloseTo(1, 3);
  });
  it('comes closer as the distance shrinks, and accounts for the latitude', () => {
    const near = handoffView({ id: 'x', lng: 0, lat: 0 }, 2.1, 1000).zoom;
    expect(near).toBeGreaterThan(2.5);
    expect(handoffView({ id: 'x', lng: 0, lat: 46.77 }, 2.1, 1000).zoom).toBeLessThan(near);
  });
  it('takes the start camera\'s zoom and view offset: the map padded so its centre stands where the globe\'s did', () => {
    const v = handoffView({ id: 'x', lng: 23.59, lat: 46.77 }, 2.1, 900, 60, 0.8, 160);
    expect(mapGlobeOutlinePx(v.zoom, 900, 46.77) / sphereOutlinePx(2.1, 900, 60, 0.8)).toBeCloseTo(1, 3);
    // MapLibre's centre point moves by half the padding: 320 px of left padding puts it 160 px right of the middle.
    expect(v.padding).toEqual({ left: 320, right: 0, top: 0, bottom: 0 });
  });
});
