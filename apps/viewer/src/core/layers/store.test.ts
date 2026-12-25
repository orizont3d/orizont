import { describe, expect, it } from 'vitest';
import { LayerStore } from '@orizont3d/core/layers/store';
import { newRecord } from '@orizont3d/core/layers/types';
import { fromModule } from './adapters';

const rec = (id: string) => newRecord(id, id.toUpperCase(), 'userdata', `file:${id}`);
const ids = (s: LayerStore) => s.getSnapshot().layers.map((l) => (l.group ? `${l.id}@${s.getSnapshot().groups.find((g) => g.id === l.group)!.name}` : l.id)).join(' ');

describe('the layer store: one list, changed only by commands', () => {
  it('adds on top, moves, groups; every change is one undo step with a name', () => {
    const s = new LayerStore();
    s.add(rec('a')); s.add(rec('b')); s.add(rec('c'));
    expect(ids(s)).toBe('c b a');
    s.move('a', -1); expect(ids(s)).toBe('c a b');
    const g = s.addGroup('Green', 'c');
    s.setGroup('a', g);
    expect(ids(s)).toBe('c@Green a@Green b');
    expect(s.bus.getSnapshot().steps.map((x) => x.id)).toEqual(['layer.add', 'layer.add', 'layer.add', 'layer.move', 'group.add', 'layer.group']);
    s.bus.undo(); s.bus.undo(); expect(ids(s)).toBe('c a b');
    s.bus.redo(); expect(ids(s)).toBe('c@Green a b');
  });
  it('style edits of one control merge; undo restores the first value', () => {
    const s = new LayerStore(); s.add(rec('a'));
    const st = s.get('a')!.style;
    for (const o of [0.2, 0.3, 0.4]) s.patch('a', 'style', { ...st, opacity: { mode: 'fixed', value: o } }, 'Opacity', 'a:opacity');
    expect(s.bus.getSnapshot().steps).toHaveLength(2);
    s.bus.undo(); expect(s.get('a')!.style.opacity).toEqual({ mode: 'fixed', value: 0.6 });
  });
  it('a drop (drag) takes the group of the place it lands in', () => {
    const s = new LayerStore(); ['d', 'c', 'b', 'a'].forEach((x) => s.add(rec(x)));
    const g = s.addGroup('G', 'b'); s.setGroup('c', g);
    expect(ids(s)).toBe('a b@G c@G d');
    s.moveToIndex('d', 2); expect(ids(s)).toBe('a b@G d@G c@G');
    s.moveToIndex('a', 3); expect(ids(s)).toBe('b@G d@G c@G a');
  });
  it('removing a group keeps its layers', () => {
    const s = new LayerStore(); s.add(rec('a')); const g = s.addGroup('G', 'a'); s.removeGroup(g);
    expect(ids(s)).toBe('a');
  });
  it('sync (the adapter of an old list) keeps what the person set, and an undo in the old list brings the layer back as it was', () => {
    const s = new LayerStore();
    const make = (id: string) => fromModule({ id, title: { en: id } }, 'en');
    s.sync(['copaci', 'servicii'], make);
    expect(ids(s)).toBe('copaci servicii');
    s.move('servicii', -1);
    s.patch('servicii', 'labels', { field: 'name', size: 14 });
    s.sync(['copaci'], make);
    expect(ids(s)).toBe('copaci');
    s.sync(['copaci', 'servicii'], make);
    expect(ids(s)).toBe('servicii copaci');
    expect(s.get('servicii')!.labels.field).toBe('name');
    expect(s.bus.getSnapshot().steps).toHaveLength(2);                 // sync itself is not a step
  });
});
