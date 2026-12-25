import { describe, expect, it } from 'vitest';
import { buildDue, movedByStory, MOVING_BUILD_MS, type BuildDue } from './city-build-due';
import layerSource from './city-layer.ts?raw';

const base: BuildDue = { ink: true, exporting: false, sourceLoaded: true, movedByStory: true, sinceBuildMs: MOVING_BUILD_MS };

describe('the ink look of the buildings during a camera move', () => {
  it('builds while the story moves the camera, not only when the map goes idle', () => {
    expect(buildDue(base)).toBe(true);
  });
  it('builds at most every MOVING_BUILD_MS', () => {
    expect(buildDue({ ...base, sinceBuildMs: MOVING_BUILD_MS - 1 })).toBe(false);
    expect(buildDue({ ...base, sinceBuildMs: MOVING_BUILD_MS * 4 })).toBe(true);
  });
  it('leaves free navigation as it was: a move by the visitor waits for idle', () => {
    expect(buildDue({ ...base, movedByStory: false, sinceBuildMs: 1e6 })).toBe(false);
    expect(movedByStory({ originalEvent: {} })).toBe(false);
    expect(movedByStory({})).toBe(true);
  });
  it('changes nothing without the ink look, live or in an export', () => {
    expect(buildDue({ ...base, ink: false })).toBe(false);
    expect(buildDue({ ...base, ink: false, exporting: true })).toBe(false);
  });
  it('in an export builds on every frame whose tiles are in, whatever the frame before did', () => {
    expect(buildDue({ ...base, exporting: true, movedByStory: false, sinceBuildMs: 0 })).toBe(true);
    expect(buildDue({ ...base, exporting: true, sourceLoaded: false })).toBe(false);
  });
});

describe('the city layer asks before it draws', () => {
  it('checks buildDue in render ahead of the hidden-mesh return, and listens to the map moving', () => {
    const render = layerSource.slice(layerSource.indexOf('  render(_gl'));
    expect(render.indexOf('buildDue(')).toBeGreaterThan(-1);
    expect(render.indexOf('buildDue(')).toBeLessThan(render.indexOf('!this.mesh?.visible'));
    expect(layerSource).toContain("map.on('move', this.onMove)");
    expect(layerSource).toContain("this.map?.off('move', this.onMove)");
  });
});
