// The direction chips toward the places next door ("↑ BACIU · <1 KM") are off in the new layout, back with
// `?f=directii`; the old layout keeps them.
import { describe, expect, it } from 'vitest';
import { EDGE_CHIPS_FLAG, edgeChipsWanted } from './edge-chips';

describe('direction chips behind ?f=directii in the new layout', () => {
  it('old layout: shown as before', () => {
    expect(edgeChipsWanted('?place=cluj-napoca')).toBe(true);
    expect(edgeChipsWanted('')).toBe(true);
  });
  it('new layout: hidden by default', () => {
    expect(edgeChipsWanted('?place=cluj-napoca&f=panouri-noi,panouri-pliabile&l=en')).toBe(false);
    expect(edgeChipsWanted('?f=panouri-pliabile')).toBe(false);
    expect(edgeChipsWanted('?f=panouri-noi')).toBe(false);
  });
  it('the flag brings them back, in either form', () => {
    expect(EDGE_CHIPS_FLAG).toBe('directii');
    expect(edgeChipsWanted('?f=panouri-noi,panouri-pliabile,directii')).toBe(true);
    expect(edgeChipsWanted('?f=panouri-noi&f=directii')).toBe(true);
  });
});
