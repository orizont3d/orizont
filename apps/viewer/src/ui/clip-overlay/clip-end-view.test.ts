// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// The ending's sky goes on behind the page's panel, left of Story's frame, and leaves with the ending; the Video's
// frame keeps its own edges.
import { describe, expect, it } from 'vitest';
import type { Story } from '../../core/stories';
import { ClipEndView, type ClipEnd, type EndFrame } from './clip-end-view';

const rect = (x: number, w: number) => () => ({ left: x, top: 0, right: x + w, bottom: 900, width: w, height: 900, x, y: 0, toJSON() { /* none */ } }) as DOMRect;
function stage(wide: boolean) {
  const box = document.createElement('div'); box.getBoundingClientRect = rect(0, 1600);
  const el = document.createElement('canvas'); el.getBoundingClientRect = rect(400, 1200);
  const gl = document.createElement('canvas'); box.append(gl);
  const map = {
    getContainer: () => box, getCanvas: () => gl, getProjection: () => ({ type: 'globe' }), setProjection: () => undefined, getPadding: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), setPadding: () => undefined,
    getMinZoom: () => 0, setMinZoom: () => undefined, getTerrain: () => null, setTerrain: () => undefined, getZoom: () => 3, jumpTo: () => undefined, isStyleLoaded: () => true, once: () => undefined, on: () => undefined, off: () => undefined,
    getStyle: () => ({ layers: [], sources: {} }), getLayer: () => undefined, getSource: () => undefined, removeLayer: () => undefined, removeSource: () => undefined, getSky: () => ({}), setSky: () => undefined,
  };
  const end = { at: () => ({ fly: 0.5 }), fly: () => ({ cam: [23, 46, 3, 0, 0], pad: {} }), flyFor: () => 2, border: () => 0, mapAlpha: () => 1, backdropUrl: async () => 'blob:sky' } as unknown as ClipEnd;
  const f: EndFrame = { el, x: 0, y: 0, w: 1200, h: 900, own: false, offset: 0, format: '16x9', ...(wide ? { wide } : {}) };
  return { box, map: map as never, end, f };
}
const story = { id: 'x', day: 1, steps: [{ cam: [23, 46, 12, 0, 0] }] } as unknown as Story;

describe('the sky of the ending', () => {
  it('fills the part left of Story\'s frame, under the map, and goes away with the ending', async () => {
    const { box, map, end, f } = stage(true), view = new ClipEndView();
    view.ending(map, end, 1, 'fly', [23, 46, 12, 0, 0], f, story, 'en'); await Promise.resolve(); await Promise.resolve();
    const beside = box.firstElementChild as HTMLElement;
    expect(beside.className).toBe('story-sky-beside'); expect(beside.style.width).toBe('400px');
    view.restore(map);
    expect(box.querySelector('.story-sky-beside')).toBeNull();
  });
  it('stays in the Video\'s frame', async () => {
    const { box, map, end, f } = stage(false), view = new ClipEndView();
    view.ending(map, end, 1, 'fly', [23, 46, 12, 0, 0], f, story, 'en'); await Promise.resolve(); await Promise.resolve();
    expect(box.querySelector('.story-sky-beside')).toBeNull();
  });
});
