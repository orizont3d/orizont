// The label placement rules on small hand-made scenes.
import { describe, expect, it } from 'vitest';
import { overlaps, placeLabels, slotBox, type LabelInput } from './label-place';

const frame = { x: 0, y: 0, w: 400, h: 300 };
const L = (id: string, x: number, y: number, priority = 1, w = 60, h = 14): LabelInput => ({ id, name: id, x, y, w, h, priority, marker: 3 });

describe('placement', () => {
  it('puts a lone label upper right, then moves it when that is not free', () => {
    expect(placeLabels([L('a', 100, 100)], { frame }).placed[0].slot).toBe('ne');
    expect(placeLabels([L('a', 380, 100)], { frame }).placed[0].slot).toBe('nw'); // right edge: upper right is outside, lower right too
    expect(placeLabels([L('a', 380, 5)], { frame }).placed[0].slot).toBe('sw');
  });
  it('never overlaps two labels, and the higher priority keeps the better slot', () => {
    const r = placeLabels([L('low', 100, 100, 1), L('high', 110, 104, 9)], { frame });
    expect(r.placed.find((p) => p.id === 'high')!.slot).toBe('ne');
    for (const a of r.placed) for (const b of r.placed) if (a !== b) expect(overlaps(a.box, b.box)).toBe(false);
  });
  it('leaves a label out, with the reason, when no slot is free', () => {
    const huge = placeLabels([L('top', 100, 100, 9, 400, 300), L('x', 200, 150, 1)], { frame });
    expect(huge.left).toEqual([{ id: 'top', why: 'outside-frame' }]); // too big for any slot; the other one is still placed
    expect(huge.placed.map((p) => p.id)).toEqual(['x']);
    const two = placeLabels([L('a', 100, 100, 9), L('b', 100, 100, 1, 60, 14)], { frame, order: ['ne'] });
    expect(two.left).toEqual([{ id: 'b', why: 'overlap' }]);
  });
  it('keeps clear of a reserved zone and of every marker, a neighbour\'s included', () => {
    const r = placeLabels([L('a', 100, 100)], { frame, reserved: [{ x: 100, y: 70, w: 100, h: 30 }] });
    expect(r.placed[0].slot).toBe('se');
    const m = placeLabels([L('a', 100, 100), { ...L('b', 110, 90, 0), w: 5, h: 5, marker: 5 }], { frame });
    expect(m.placed.find((p) => p.id === 'a')!.slot).not.toBe('ne');
  });
  it('tries the last position first (no flicker) and does not depend on the input order', () => {
    const prev = new Map([['a', 'se' as const]]);
    expect(placeLabels([L('a', 100, 100)], { frame, previous: prev }).placed[0].slot).toBe('se');
    const set = [L('a', 100, 100, 5), L('b', 120, 108, 5), L('c', 90, 95, 2)];
    const one = placeLabels(set, { frame }), two = placeLabels([...set].reverse(), { frame });
    expect(Object.fromEntries(one.placed.map((p) => [p.id, p.slot]))).toEqual(Object.fromEntries(two.placed.map((p) => [p.id, p.slot])));
  });
  it('refuses bad input instead of placing it', () => {
    const r = placeLabels([{ ...L('n', NaN, 1) }, { ...L('z', 1, 1), w: 0 }], { frame });
    expect(r.left).toEqual([{ id: 'n', why: 'invalid' }, { id: 'z', why: 'invalid' }]);
  });
  it('the slot boxes touch the marker\'s gap on the right side', () => {
    const l = L('a', 100, 100);
    expect(slotBox(l, 'ne', 2)).toEqual({ x: 105, y: 81, w: 60, h: 14 });
    expect(slotBox(l, 'sw', 2)).toEqual({ x: 35, y: 105, w: 60, h: 14 });
  });
});
