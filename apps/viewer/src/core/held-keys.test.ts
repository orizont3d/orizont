import { describe, expect, it } from 'vitest';
import { HeldKeys } from './held-keys';

const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down' } as const;

describe('HeldKeys', () => {
  it('keeps an action on while any of its keys is held', () => {
    const k = new HeldKeys(MAP);
    k.set('KeyW', true); k.set('ArrowUp', true);
    k.set('KeyW', false);
    expect(k.has('up')).toBe(true);
    k.set('ArrowUp', false);
    expect(k.has('up')).toBe(false);
  });
  it('ignores codes outside the map and repeated key downs', () => {
    const k = new HeldKeys(MAP);
    expect(k.set('KeyZ', true)).toBe(false);
    k.set('KeyS', true); k.set('KeyS', true); k.set('KeyS', false);
    expect(k.has('down')).toBe(false);
  });
  it('clears everything at once (focus lost)', () => {
    const k = new HeldKeys(MAP);
    k.set('KeyW', true); k.set('KeyS', true);
    k.clear();
    expect(k.has('up') || k.has('down')).toBe(false);
  });
});
