import { describe, expect, it } from 'vitest';
import { CERTAINTY_STEPS, CERTAINTY_TEXT, certaintyStep } from './certainty';

describe('how certain a layer is, on four steps (element 12)', () => {
  it('runs from near certain to hypothetical, named in both languages', () => {
    expect(CERTAINTY_STEPS).toEqual(['near', 'likely', 'foreseeable', 'hypothetical']);
    expect(CERTAINTY_TEXT.en.likely[0]).toBe('More than likely');
    expect(CERTAINTY_TEXT.ro.hypothetical[0]).toBe('Ipotetic');
  });

  it('a measured layer is near certain, a model more than likely unless it says otherwise', () => {
    expect(certaintyStep({})).toBe('near');
    expect(certaintyStep({ simulation: { ro: ['', '', ''], en: ['', '', ''] } })).toBe('likely');
    expect(certaintyStep({ simulation: { ro: ['', '', ''], en: ['', '', ''] }, certainty: 'foreseeable' })).toBe('foreseeable');
    expect(certaintyStep({ certainty: 'hypothetical' })).toBe('hypothetical');
  });
});
