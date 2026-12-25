// @vitest-environment happy-dom
// The tour's step 2 ("Play a story") sat over the home card and the list of places it points at. Geometry only, no
// picture: on every step of both tours, in the layouts of the home view, a place's map and a phone, the bubble never
// covers its target's box, and the target is the one marked.
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FirstRunTour, TOUR, TOUR_PUBLIC } from './FirstRunTour';
import { boxesOverlap, placeBeside, type Box } from './tour-place';
import { resetTourMemory } from '../core/ui-simple';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
const BUBBLE_H = 194;
const restore: (() => void)[] = [];
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; resetTourMemory(); while (restore.length) restore.pop()!(); });

/** A layout: the window and the box of each `data-tour` element (null: in the page but hidden, no box). */
interface Layout { name: string; view: { width: number; height: number }; boxes: Record<string, Box | null> }
const b = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });
// Read from the public build at 1440 x 900 (the home view and Manhattan's map), and a phone of 390 x 844.
const HOME: Layout = { name: 'home', view: { width: 1440, height: 900 }, boxes: { search: b(249, 0, 885, 63), stories: null, places: b(16, 80, 420, 423), share: b(1150, 18, 74, 27) } };
const MAP: Layout = { name: 'map', view: { width: 1440, height: 900 }, boxes: { search: b(249, 0, 759, 63), stories: b(1025, 11, 91, 44), layers: b(925, 11, 91, 44), share: b(1150, 18, 74, 27), data: b(1230, 11, 80, 44) } };
const PHONE: Layout = { name: 'phone home', view: { width: 390, height: 844 }, boxes: { search: b(12, 8, 366, 48), stories: null, places: b(12, 70, 366, 420), share: b(300, 8, 60, 44) } };

function stub(layout: Layout) {
  const proto = HTMLElement.prototype;
  const rect0 = proto.getBoundingClientRect, rects0 = proto.getClientRects;
  const boxOf = (el: Element) => { const k = el.getAttribute('data-tour'); return k ? layout.boxes[k] ?? null : null; };
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const x = boxOf(this) ?? b(0, 0, 0, 0);
    return { ...x, x: x.left, y: x.top, right: x.left + x.width, bottom: x.top + x.height, toJSON() {} } as DOMRect;
  };
  proto.getClientRects = function (this: HTMLElement) { return (boxOf(this) ? [this.getBoundingClientRect()] : []) as unknown as DOMRectList; };
  const h = Object.getOwnPropertyDescriptor(proto, 'offsetHeight');
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.classList.contains('od-tour') ? BUBBLE_H : 0; } });
  const iw = Object.getOwnPropertyDescriptor(window, 'innerWidth'), ih = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: layout.view.width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: layout.view.height });
  restore.push(() => {
    proto.getBoundingClientRect = rect0; proto.getClientRects = rects0;
    if (h) Object.defineProperty(proto, 'offsetHeight', h); else delete (proto as unknown as Record<string, unknown>).offsetHeight;
    if (iw) Object.defineProperty(window, 'innerWidth', iw);
    if (ih) Object.defineProperty(window, 'innerHeight', ih);
  });
}

/** Walks the whole tour in a layout; for each step: the marked target's box and the bubble's. */
function walk(layout: Layout, isPublic: boolean) {
  stub(layout);
  host = document.createElement('div'); document.body.appendChild(host);
  host.innerHTML = Object.keys(layout.boxes).map((k) => `<div data-tour="${k}"></div>`).join('');
  const mount = document.createElement('div'); host.appendChild(mount);
  root = createRoot(mount);
  act(() => root!.render(createElement(FirstRunTour, { lang: 'en', auto: false, isPublic })));
  act(() => host!.querySelector<HTMLButtonElement>('.od-start')!.click());
  const out: { step: number; target: string | null; targetBox: Box | null; bubble: Box }[] = [];
  const n = (isPublic ? TOUR_PUBLIC : TOUR).en.steps.length;
  for (let i = 0; i < n; i++) {
    const dlg = host.querySelector<HTMLElement>('.od-tour')!;
    const marked = [...host.querySelectorAll<HTMLElement>('.od-tour-target')];
    expect(marked.length).toBeLessThanOrEqual(1);
    const target = marked[0]?.getAttribute('data-tour') ?? null;
    const w = Math.min(340, layout.view.width - 32);
    out.push({ step: i, target, targetBox: target ? layout.boxes[target] : null, bubble: b(parseFloat(dlg.style.left), parseFloat(dlg.style.top), w, BUBBLE_H) });
    const next = [...dlg.querySelectorAll('button')].find((x) => x.textContent === TOUR.en.next);
    if (next) act(() => next.click());
  }
  return out;
}

describe('the tour bubble beside its target (note 1)', () => {
  it('step 2 on the home view marks the home card and stands beside it, the card and its places in sight', () => {
    const steps = walk(HOME, true);
    const two = steps[1];
    expect(two.target).toBe('places');
    expect(boxesOverlap(two.bubble, HOME.boxes.places!)).toBe(false);
    // beside the card: to its right, at its height
    expect(two.bubble.left).toBeGreaterThanOrEqual(16 + 420);
  });

  for (const [layout, isPublic] of [[HOME, true], [MAP, true], [MAP, false], [PHONE, true]] as const) {
    it(`on every step (${isPublic ? 'public' : 'full'} tour, ${layout.name}) the bubble never covers its target, inside the window`, () => {
      for (const s of walk(layout, isPublic)) {
        if (!s.targetBox) continue;
        expect(boxesOverlap(s.bubble, s.targetBox), `step ${s.step + 1} on ${s.target}`).toBe(false);
        expect(s.bubble.left).toBeGreaterThanOrEqual(0);
        expect(s.bubble.top).toBeGreaterThanOrEqual(0);
        expect(s.bubble.left + s.bubble.width).toBeLessThanOrEqual(layout.view.width);
        expect(s.bubble.top + s.bubble.height).toBeLessThanOrEqual(layout.view.height);
      }
    });
  }
});

describe('placeBeside', () => {
  it('never covers a target when the window has room beside it, wherever the target is', () => {
    const view = { width: 1440, height: 900 }, size = { width: 340, height: 194 };
    for (let x = 0; x <= 1400; x += 40) for (let y = 0; y <= 860; y += 40) for (const [w, h] of [[40, 40], [90, 44], [420, 420], [880, 64], [300, 700]]) {
      if (x + w > view.width || y + h > view.height) continue;
      const t = b(x, y, w, h);
      const at = placeBeside(t, size, view);
      expect(boxesOverlap(b(at.left, at.top, size.width, size.height), t), `target ${x},${y} ${w}x${h}`).toBe(false);
    }
  });

  it('puts a tall card to its right, a small button under it, and keeps the window margin', () => {
    expect(placeBeside(b(16, 80, 420, 423), { width: 340, height: 194 }, { width: 1440, height: 900 }).side).toBe('right');
    expect(placeBeside(b(1025, 11, 91, 44), { width: 340, height: 194 }, { width: 1440, height: 900 }).side).toBe('below');
    const at = placeBeside(b(1400, 11, 30, 44), { width: 340, height: 194 }, { width: 1440, height: 900 });
    expect(at.left + 340).toBeLessThanOrEqual(1440 - 16);
  });

  it('a target the width of a phone: the bubble goes under or over it', () => {
    const at = placeBeside(b(12, 70, 366, 420), { width: 358, height: 194 }, { width: 390, height: 844 });
    expect(at.side).toBe('below');
    expect(boxesOverlap(b(at.left, at.top, 358, 194), b(12, 70, 366, 420))).toBe(false);
  });
});
