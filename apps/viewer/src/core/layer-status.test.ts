import { describe, expect, it } from 'vitest';
import { layerStatus, unlabeled } from './layer-status';
import { modules } from './modules';

const SIM = { en: ['a', 'b', 'c'], ro: ['a', 'b', 'c'] } as never;

describe('the layer status in its switch', () => {
  it('a declared status is said as is', () => {
    expect(layerStatus({ status: 'official' })).toBe('official');
    expect(layerStatus({ status: 'drawn' })).toBe('drawn');
  });
  it('a layer that says it is a model (simulation) is modeled, without a declared status', () => {
    expect(layerStatus({ simulation: SIM })).toBe('modeled');
    expect(layerStatus({ status: 'modeled', simulation: SIM })).toBe('modeled');
  });
  it('nothing declared = no label, never a guess; a status against its own simulation = no label, a conflict', () => {
    expect(layerStatus({})).toBeNull();
    expect(layerStatus({ status: 'official', simulation: SIM })).toBeNull();
    expect(unlabeled([{ id: 'a' }, { id: 'b', status: 'drawn', simulation: SIM }, { id: 'c', simulation: SIM }])).toEqual([{ id: 'a', why: 'undeclared' }, { id: 'b', why: 'conflict' }]);
  });
  it('no module of the app declares a status against its own simulation', () => {
    expect(unlabeled(Object.values(modules)).filter((u) => u.why === 'conflict')).toEqual([]);
  });
});
