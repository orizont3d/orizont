import { describe, expect, it } from 'vitest';
import { dayTarget, page } from './day-addresses.ts';

describe('the day pages', () => {
  it('carries the description and the preview tags', () => {
    const html = page('../../?zi=x', 'Ziua 5: Ce vezi', { description: 'Urca pe "deal"', image: 'https://ex.org/zi/x/thumb.webp' });
    expect(html).toContain('<meta name="description" content="Urca pe deal">');
    expect(html).toContain('<meta property="og:image" content="https://ex.org/zi/x/thumb.webp">');
    expect(html).toContain('summary_large_image');
  });
  it('has no image without an absolute address, and no preview tags without a description', () => {
    expect(page('a', 't', { description: 'd' })).not.toContain('og:image');
    expect(page('a', 't')).not.toContain('og:');
  });
  it('L2: in the public build a story page forwards straight into the story (Story, step 1)', () => {
    expect(dayTarget('01-copacii-cluj', 'ro', true)).toBe('../../?story=01-copacii-cluj&s=1');
    expect(dayTarget('01-copacii-cluj', 'en', true)).toBe('../../../?story=01-copacii-cluj&s=1&l=en');
    expect(dayTarget('01-copacii-cluj', 'ro', false)).toBe('../../?zi=01-copacii-cluj');
    expect(dayTarget('01-copacii-cluj', 'en', false)).toBe('../../../?zi=01-copacii-cluj&l=en');
  });
});
