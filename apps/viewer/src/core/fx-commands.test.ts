import { describe, expect, it } from 'vitest';
import { fxSetCommand, searchCommands } from './fx-commands';
import { FX_FAMILIES } from './fx-families';
import { CommandBus } from '@orizont3d/core/commands/bus';
import { COMMANDS } from '@orizont3d/core/commands/catalog';

describe('Tune edits as commands on the shared bus', () => {
  it('a catalog command, undone and redone by the bus; a drag is one step', () => {
    const bus = new CommandBus();
    const state: Record<string, unknown> = {};
    const apply = (p: string, v: unknown) => { state[p] = v; };
    const path = 'fx.bloom.strength';
    let prev: unknown = undefined;
    for (const v of [1, 2, 3]) { bus.execute(fxSetCommand({ path, value: v, prev, family: { id: 'bloom', label: 'Bloom' }, paramLabel: 'strength', apply })); prev = v; }
    expect(COMMANDS.some((c) => c.id === 'tune.set')).toBe(true);
    expect(state[path]).toBe(3);
    expect(bus.getSnapshot().steps.length).toBe(1);
    expect(bus.getSnapshot().undoLabel).toBe('Tune Bloom: strength');
    bus.undo();
    expect(state[path]).toBeUndefined();
    bus.redo();
    expect(state[path]).toBe(3);
  });
});

describe('the command search (Cmd+K)', () => {
  it('lists the catalog commands with a runner here, then the effects; every word must match', () => {
    const opened: string[] = [];
    const r = searchCommands('effect', { lang: 'en', families: FX_FAMILIES, runners: { 'tune.set': () => opened.push('tune') }, openEffect: (id) => opened.push(id) });
    expect(r[0].id).toBe('tune.set');
    const bloom = searchCommands('bloom', { lang: 'en', families: FX_FAMILIES, runners: {}, openEffect: (id) => opened.push(id) });
    expect(bloom.some((e) => e.id === 'fx.open:bloom')).toBe(true);
    bloom.find((e) => e.id === 'fx.open:bloom')!.run();
    expect(opened).toEqual(['bloom']);
    expect(searchCommands('', { lang: 'en', families: FX_FAMILIES, runners: {}, openEffect: () => {} })).toEqual([]);
    // a command with no runner in the viewer (the layer store's) is not offered
    expect(searchCommands('layer', { lang: 'en', families: [], runners: {}, openEffect: () => {} })).toEqual([]);
  });
});
