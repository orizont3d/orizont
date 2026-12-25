import { describe, expect, it } from 'vitest';
import { withoutEffects } from './stories';

describe('withoutEffects', () => {
  const theme = { id: 't', effects: ['carriageways', 'traffic', 'lamps', 'windows'] };
  it('takes away the effects a story names with "!"', () => {
    expect(withoutEffects(theme, ['boundary-mask', '!traffic', '!lamps']).effects).toEqual(['carriageways', 'windows']);
  });
  it('keeps the same theme object when nothing is turned off', () => {
    expect(withoutEffects(theme, ['boundary-mask'])).toBe(theme);
    expect(withoutEffects(theme, undefined)).toBe(theme);
  });
});
