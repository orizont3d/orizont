import { describe, expect, it } from 'vitest';
import { useColorExpression, familyOfUse, USE_FAMILIES } from './building-use';

describe('what the city is made of', () => {
  it('puts a recorded use in its family, another recorded use in other, and nothing in none', () => {
    expect(familyOfUse('apartments')).toBe('home');
    expect(familyOfUse('Church')).toBe('worship');
    expect(familyOfUse('university')).toBe('school');
    expect(familyOfUse('greenhouse')).toBe('other');
    expect(familyOfUse('yes')).toBeNull();
    expect(familyOfUse(null)).toBeNull();
  });

  it('builds a match expression over every class with grey for no use', () => {
    const e = JSON.stringify(useColorExpression());
    expect(e).toContain('"apartments"');
    expect(e).toContain(USE_FAMILIES.worship.color);
    expect(e).toContain('#8f8f8f');
  });
});
