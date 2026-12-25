import { describe, expect, it } from 'vitest';
import { SIGNAL_CYCLE, signalLit } from './furniture-layer';

describe('the traffic signals\' lenses on the clip\'s clock', () => {
  it('green, then amber, then red, then green again', () => {
    expect(signalLit(0)).toBe('green');
    expect(signalLit(SIGNAL_CYCLE.green + 1)).toBe('amber');
    expect(signalLit(SIGNAL_CYCLE.green + SIGNAL_CYCLE.amber + 1)).toBe('red');
    expect(signalLit(SIGNAL_CYCLE.green + SIGNAL_CYCLE.amber + SIGNAL_CYCLE.red + 1)).toBe('green');
    expect(signalLit(-1)).toBe('red');
  });
});
