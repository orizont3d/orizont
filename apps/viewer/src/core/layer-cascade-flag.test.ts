import { describe, expect, it } from 'vitest';
import { LAYER_CASCADE_DEFAULT, LAYER_CASCADE_FLAG, LAYER_CASCADE_ID, layerCascadeOn } from './layer-cascade-flag';

describe('layer cascade flag', () => {
  it('is on at launch for a visitor without the flag by default', () => {
    expect(LAYER_CASCADE_DEFAULT).toBe(true);
    expect(LAYER_CASCADE_FLAG.enabled).toBe(true);
    expect(layerCascadeOn('')).toBe(true);
    expect(layerCascadeOn('?place=cluj-napoca&m=copaci')).toBe(true);
  });
  it('with the default off: off for a visitor without the flag', () => {
    expect(layerCascadeOn('', false)).toBe(false);
    expect(layerCascadeOn('?place=cluj-napoca&m=copaci', false)).toBe(false);
    expect(layerCascadeOn('?f=acces', false)).toBe(false);
  });
  it('with the default off: ?f=cascada turns it on, alone or in a list', () => {
    expect(LAYER_CASCADE_ID).toBe('cascada');
    expect(layerCascadeOn('?f=cascada', false)).toBe(true);
    expect(layerCascadeOn('?f=acces,cascada', false)).toBe(true);
    expect(layerCascadeOn('?f=acces&f=cascada', false)).toBe(true);
  });
});
