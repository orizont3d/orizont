// @vitest-environment happy-dom
// A click on an empty spot of the start globe opens the point's own map through `openPoint` (StartGlobe.tsx: the
// globe's flight to the point); the note "No map stories here yet" only when the point cannot be opened; a click near
// a place's dot still flies to the place.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachGlobeClick, type OpenPoint } from './globe-click';
import { askPoint, flightOfPoint } from './point-pick';
import { vector3ToLatLng } from './utils/coordinates';
import type { StartGlobeEngine } from './engine';
import type { Flight } from './start-view';

const W = 800, H = 600;
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

function host() {
  const outer = document.createElement('div'), mid = document.createElement('div'), inner = document.createElement('div');
  const canvas = document.createElement('canvas');
  inner.appendChild(canvas); mid.appendChild(inner); outer.appendChild(mid); document.body.appendChild(outer);
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: W, height: H, right: W, bottom: H, toJSON: () => ({}) } as DOMRect);
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
  camera.position.set(0, 0, 3); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const flight: { current: Flight | null } = { current: null };
  const fly = vi.fn();
  return { canvas, camera, flight, fly, g: { camera, canvas, flight, fly } as unknown as StartGlobeEngine };
}
const click = (el: HTMLElement, x: number, y: number) => {
  el.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true }));
  el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
};
const settle = () => new Promise((r) => setTimeout(r, 20));
// a place on the far side of the Earth from this camera
const centre = vector3ToLatLng(0, 0, 1);
const far = [{ id: 'cluj-napoca', name: 'Cluj-Napoca', lat: -centre.lat, lng: centre.lng + 180, count: 30 }];

describe('a click on an empty spot of the start globe', () => {
  it('opens the point under it through openPoint; no note', async () => {
    const h = host();
    const openPoint = vi.fn<OpenPoint>(({ lat, lng }) => askPoint(h.flight, lat, lng));
    const off = attachGlobeClick(h.g, { lang: 'en', cities: () => far as never, openPoint });
    click(h.canvas, W / 2, H / 2);
    await settle();
    expect(openPoint).toHaveBeenCalledTimes(1);
    const at = openPoint.mock.calls[0][0];
    expect(at.lat).toBeCloseTo(centre.lat, 3);
    expect(at.lng).toBeCloseTo(centre.lng, 3);
    // the globe's flight to the point: its landing hands over with the id loc:<lat>,<lng>
    expect(h.flight.current?.id).toBe(flightOfPoint(at.lat, at.lng).id);
    expect(document.querySelector('.sg-globe-note')).toBeNull();
    off();
  });
  it('the note only when the point cannot be opened', async () => {
    const h = host();
    const off = attachGlobeClick(h.g, { lang: 'en', cities: () => far as never, openPoint: () => false });
    click(h.canvas, W / 2, H / 2);
    await settle();
    const note = document.querySelector('.sg-globe-note');
    expect(note?.textContent).toContain('No map stories here yet.');
    expect(note?.querySelector('.sg-globe-note-place')?.textContent).toContain('Cluj-Napoca');
    off();
  });
  it('a click near a place\'s dot flies to the place, not to the point', async () => {
    const h = host();
    const openPoint = vi.fn<OpenPoint>(() => true);
    const off = attachGlobeClick(h.g, { lang: 'en', cities: () => [{ id: 'here', name: 'Here', lat: centre.lat, lng: centre.lng }] as never, openPoint });
    click(h.canvas, W / 2 + 10, H / 2);
    await settle();
    expect(h.fly).toHaveBeenCalledWith('here');
    expect(openPoint).not.toHaveBeenCalled();
    off();
  });
  it('askPoint leaves a flight already asked for (a place\'s own click wins)', () => {
    const flight: { current: Flight | null } = { current: { id: 'cluj-napoca', lat: 46.77, lng: 23.59 } as Flight };
    expect(askPoint(flight, 10, 20)).toBe(false);
    expect(flight.current?.id).toBe('cluj-napoca');
    flight.current = null;
    expect(askPoint(flight, Number.NaN, 20)).toBe(false);
    expect(askPoint(flight, 10, 20)).toBe(true);
    expect((flight.current as Flight | null)?.id).toBe('loc:10.000000,20.000000');
  });
});
