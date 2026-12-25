import { describe, expect, it } from 'vitest';
import { captionOf } from './clip-caption';

describe('what carries a step\'s words in the clip', () => {
  it('the step card by default', () => {
    expect(captionOf('')).toBe('card');
    expect(captionOf('?story=01-copacii-cluj&l=ro')).toBe('card');
    expect(captionOf('?card=title,hook,cartouche')).toBe('card');
  });
  it('card=subtitle keeps the old burned subtitle, alone or among the cards', () => {
    expect(captionOf('?export=16x9&card=subtitle')).toBe('subtitle');
    expect(captionOf('?card=title,number,subtitle')).toBe('subtitle');
  });
  it('caption= says it outright, the clean variant too, and wins over card=', () => {
    expect(captionOf('?caption=none')).toBe('none');
    expect(captionOf('?caption=subtitle')).toBe('subtitle');
    expect(captionOf('?caption=card&card=subtitle')).toBe('card');
    expect(captionOf('?caption=wrong')).toBe('card');
  });
});
