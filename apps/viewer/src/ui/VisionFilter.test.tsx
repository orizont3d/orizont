import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisionFilter, visionMatrix } from './VisionFilter';

describe('the page as seen with a colour vision deficiency', () => {
  it('is nothing when off', () => { expect(renderToStaticMarkup(<VisionFilter mode="off" />)).toBe(''); });
  it('applies the deficiency\'s matrix in linear RGB to the whole app', () => {
    const html = renderToStaticMarkup(<VisionFilter mode="deuteranopia" />);
    expect(html).toContain('color-interpolation-filters="linearRGB"');
    expect(html).toContain('#root { filter: url(#od-vision); }');
    expect(visionMatrix('deuteranopia').startsWith('0.367322 0.860646 -0.227968 0 0')).toBe(true);
    expect(visionMatrix('achromatopsia').split(/\s+/).length).toBe(20);
  });
});
