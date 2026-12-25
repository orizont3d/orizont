import { describe, expect, it } from 'vitest';
import { applyModuleOrder, blocks, decodeOrder, moveTo, normalizeGroups, orderedIds, setGroup, step, stepGroup } from './order';

const L = (spec: string) => spec.split(' ').map((t) => { const [id, group] = t.split('@'); return { id, group: group ?? null }; });
const S = (list: { id: string; group?: string | null }[]) => list.map((x) => (x.group ? `${x.id}@${x.group}` : x.id)).join(' ');

describe('layer order: the list order is the drawing order, top first', () => {
  it('moves to a position, clamped', () => { expect(S(moveTo(L('a b c d'), 'd', 0))).toBe('d a b c'); expect(S(moveTo(L('a b c'), 'a', 9))).toBe('b c a'); });
  it('steps up and down inside the same group', () => { expect(S(step(L('a b@g c@g d'), 'c', -1))).toBe('a c@g b@g d'); });
  it('at a group edge it first leaves the group in place, then moves', () => {
    const once = step(L('a b@g c@g d'), 'b', -1);
    expect(S(once)).toBe('a b c@g d');
    expect(S(step(once, 'b', -1))).toBe('b a c@g d');
  });
  it('a layer stepping onto a group joins it in place', () => { expect(S(step(L('a b@g c@g d'), 'd', -1))).toBe('a b@g c@g d@g'); });
  it('at the very top or bottom, nothing moves (a grouped layer leaves its group)', () => { expect(S(step(L('a b'), 'a', -1))).toBe('a b'); expect(S(step(L('a@g b@g'), 'a', -1))).toBe('a b@g'); });
  it('setGroup puts the layer at the end of the group block, keeps groups contiguous', () => {
    expect(S(setGroup(L('a@g b c@g d'), 'd', 'g'))).toBe('a@g b c@g d@g');
    expect(S(setGroup(L('a@g b@g c'), 'c', 'g'))).toBe('a@g b@g c@g');
    expect(S(setGroup(L('a@g b@g c'), 'a', null))).toBe('b@g a c');
  });
  it('normalizes a hand-written file: a group gathers at its first member', () => { expect(S(normalizeGroups(L('a@g b c@g d')))).toBe('a@g c@g b d'); });
  it('moves a whole group by one block', () => {
    expect(S(stepGroup(L('a b@g c@g d'), 'g', -1))).toBe('b@g c@g a d');
    expect(S(stepGroup(L('a b@g c@g d'), 'g', 1))).toBe('a d b@g c@g');
    expect(blocks(L('a b@g c@g d')).map((b) => b.items.length)).toEqual([1, 2, 1]);
  });
  it('the viewer: the link order (lo=) keeps only known modules, the rest follow', () => {
    expect(decodeOrder('copaci,x,servicii,copaci', ['servicii', 'copaci'])).toEqual(['copaci', 'servicii']);
    expect(orderedIds(['servicii', 'copaci', 'ape'], ['ape', 'servicii'])).toEqual(['ape', 'servicii', 'copaci']);
  });
  it('re-stacks the modules on the MapLibre map under whatever sat above them (basemap labels stay on top)', () => {
    let layers = [{ id: 'bg' }, { id: 'od:a', source: 'p/a' }, { id: 'od:a-line', source: 'p/a' }, { id: 'od:b', source: 'p/b' }, { id: 'labels' }];
    const map = { getStyle: () => ({ layers }), moveLayer: (id: string, before?: string) => { const it = layers.find((l) => l.id === id)!; layers = layers.filter((l) => l.id !== id); const i = before ? layers.findIndex((l) => l.id === before) : layers.length; layers.splice(i, 0, it); } };
    applyModuleOrder(map, { a: 'p/a', b: 'p/b' }, ['a', 'b']);
    expect(layers.map((l) => l.id)).toEqual(['bg', 'od:b', 'od:a', 'od:a-line', 'labels']);
  });
});

describe('applyModuleOrder does nothing when the order is already right (no styledata loop)', () => {
  it('returns no move', () => {
    const layers = [{ id: 'od:b', source: 'p/b' }, { id: 'od:a', source: 'p/a' }, { id: 'labels' }];
    let moves = 0;
    expect(applyModuleOrder({ getStyle: () => ({ layers }), moveLayer: () => { moves++; } }, { a: 'p/a', b: 'p/b' }, ['a', 'b'])).toEqual([]);
    expect(moves).toBe(0);
  });
});
