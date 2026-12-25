import { describe, expect, it } from 'vitest';
import { CommandBus, setter, type Command } from './bus';
import { COMMANDS, commandInfo } from './catalog';

describe('the command bus', () => {
  const counter = () => { let v = 0; return { get: () => v, set: (n: number) => { v = n; } }; };
  it('runs, undoes and redoes, with the labels shown in the History list', () => {
    const bus = new CommandBus(); const c = counter();
    bus.execute(setter({ id: 'tune.set', label: 'Set 1' }, c.get, c.set, 1));
    bus.execute(setter({ id: 'tune.set', label: 'Set 2' }, c.get, c.set, 2));
    expect(c.get()).toBe(2);
    expect(bus.getSnapshot().undoLabel).toBe('Set 2');
    bus.undo(); expect(c.get()).toBe(1);
    expect(bus.getSnapshot().steps.map((s) => [s.label, s.done])).toEqual([['Set 1', true], ['Set 2', false]]);
    bus.redo(); expect(c.get()).toBe(2);
  });
  it('a new command after an undo drops the undone ones', () => {
    const bus = new CommandBus(); const c = counter();
    bus.execute(setter({ id: 'tune.set', label: 'a' }, c.get, c.set, 1)); bus.undo();
    bus.execute(setter({ id: 'tune.set', label: 'b' }, c.get, c.set, 5));
    expect(bus.getSnapshot().canRedo).toBe(false); expect(bus.getSnapshot().steps).toHaveLength(1);
  });
  it('merges a run of the same control (key) into one step, undo goes back to before the first', () => {
    const bus = new CommandBus(); const c = counter();
    for (const v of [1, 2, 3, 4]) bus.execute(setter({ id: 'tune.set', label: `opacity ${v}`, key: 'op' }, c.get, c.set, v));
    expect(bus.getSnapshot().steps).toHaveLength(1); expect(bus.getSnapshot().undoLabel).toBe('opacity 4');
    bus.undo(); expect(c.get()).toBe(0);
    bus.redo(); expect(c.get()).toBe(4);
  });
  it('jumps to a step of the History (several undos or redos at once)', () => {
    const bus = new CommandBus(); const c = counter();
    for (const v of [1, 2, 3]) bus.execute(setter({ id: 'tune.set', label: `${v}` }, c.get, c.set, v));
    bus.jump(1); expect(c.get()).toBe(1); expect(bus.getSnapshot().position).toBe(1);
    bus.jump(3); expect(c.get()).toBe(3);
    bus.jump(0); expect(c.get()).toBe(0);
  });
  it('keeps at most `limit` steps', () => {
    const bus = new CommandBus(3); const c = counter();
    for (const v of [1, 2, 3, 4, 5]) bus.execute(setter({ id: 'tune.set', label: `${v}` }, c.get, c.set, v));
    expect(bus.getSnapshot().steps.map((s) => s.label)).toEqual(['3', '4', '5']);
  });
  it('every command name is in the catalog once, with a label (the command search reads it)', () => {
    expect(new Set(COMMANDS.map((c) => c.id)).size).toBe(COMMANDS.length);
    expect(COMMANDS.every((c) => c.label.length > 3)).toBe(true);
    expect(commandInfo('layer.move')?.label).toBe('Move a layer');
  });

  describe('batch: several commands as ONE undo step', () => {
    const log = (out: string[], n: string): Command => ({ id: 'tune.set', label: n, do: () => { out.push(`do ${n}`); }, undo: () => { out.push(`undo ${n}`); } });
    it('does the commands in order, undoes them in reverse order, redoes in order, as one step', () => {
      const bus = new CommandBus(); const out: string[] = [];
      expect(bus.batch({ id: 'style.import', label: 'Import' }, () => { bus.execute(log(out, 'a')); bus.execute(log(out, 'b')); bus.execute(log(out, 'c')); })).toBe(true);
      expect(out).toEqual(['do a', 'do b', 'do c']);
      expect(bus.getSnapshot().steps.map((x) => x.label)).toEqual(['Import']);
      out.length = 0; bus.undo();
      expect(out).toEqual(['undo c', 'undo b', 'undo a']);
      out.length = 0; bus.redo();
      expect(out).toEqual(['do a', 'do b', 'do c']);
    });
    it('a batch inside a batch joins the outer one', () => {
      const bus = new CommandBus(); const out: string[] = [];
      bus.batch({ id: 'style.import', label: 'Outer' }, () => {
        bus.execute(log(out, 'a'));
        bus.batch({ id: 'style.import', label: 'Inner' }, () => { bus.execute(log(out, 'b')); });
        bus.execute(log(out, 'c'));
      });
      expect(bus.getSnapshot().steps.map((x) => x.label)).toEqual(['Outer']);
      out.length = 0; bus.undo();
      expect(out).toEqual(['undo c', 'undo b', 'undo a']);
    });
    it('if run throws, what was done is undone, nothing is recorded and the error goes on', () => {
      const bus = new CommandBus(); const out: string[] = [];
      expect(() => bus.batch({ id: 'style.import', label: 'Import' }, () => { bus.execute(log(out, 'a')); bus.execute(log(out, 'b')); throw new Error('boom'); })).toThrow('boom');
      expect(out).toEqual(['do a', 'do b', 'undo b', 'undo a']);
      expect(bus.getSnapshot().steps).toEqual([]);
      bus.execute(log(out, 'later'));
      expect(bus.getSnapshot().steps).toHaveLength(1);
    });
    it('an empty batch records nothing and keeps the redo list', () => {
      const bus = new CommandBus(); const out: string[] = [];
      bus.execute(log(out, 'a')); bus.undo();
      expect(bus.batch({ id: 'style.import', label: 'Import' }, () => {})).toBe(false);
      expect(bus.getSnapshot().steps.map((x) => x.label)).toEqual(['a']);
      expect(bus.getSnapshot().canRedo).toBe(true);
    });
    it('a batch clears the redo list and counts as one step', () => {
      const bus = new CommandBus(); const out: string[] = [];
      bus.execute(log(out, 'a')); bus.undo();
      bus.batch({ id: 'style.import', label: 'Import' }, () => { bus.execute(log(out, 'b')); bus.execute(log(out, 'c')); });
      expect(bus.getSnapshot().canRedo).toBe(false);
      expect(bus.getSnapshot().position).toBe(1);
    });
  });
});
