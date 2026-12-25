import { describe, expect, it } from 'vitest';
import { D_ON_PUBLIC, isNonCommercialLicense, licenseGate, profileOfUse, stricterProfile } from './profile';

describe('the one license gate (core/profile.ts licenseGate)', () => {
  it('commercial: only tier A or C passes, and never with a non-commercial license', () => {
    expect(licenseGate({ tier: 'A', license: 'ODbL-1.0' }, 'commercial')).toEqual({ allowed: true, tier: 'A', nonCommercial: false, reason: null });
    expect(licenseGate({ tier: 'C', license: 'Terms of service' }, 'commercial').allowed).toBe(true);
    expect(licenseGate({ tier: 'B', license: 'CC BY-NC 4.0' }, 'commercial')).toMatchObject({ allowed: false, reason: 'non-commercial' });
    expect(licenseGate({ tier: 'D', license: '?' }, 'commercial')).toMatchObject({ allowed: false, reason: 'unconfirmed' });
    // a license that forbids commercial use wins over a tier A or C written next to it by hand
    expect(licenseGate({ tier: 'A', license: 'CC BY-NC 4.0' }, 'commercial')).toMatchObject({ allowed: false, nonCommercial: true, reason: 'non-commercial' });
    expect(licenseGate({ tier: 'C', license: 'Non-commercial use only' }, 'commercial').allowed).toBe(false);
    // a result made from a non-commercial input, whatever its own tier
    expect(licenseGate({ tier: 'C', license: 'mixed', nonCommercial: true }, 'commercial').allowed).toBe(false);
  });
  it('no tier counts as D (not confirmed)', () => {
    expect(licenseGate({}, 'commercial')).toMatchObject({ allowed: false, tier: 'D', reason: 'unconfirmed' });
    expect(licenseGate({ tier: null, license: 'CC0-1.0' }, 'commercial').allowed).toBe(false);
  });
  it('public: non-commercial passes with a notice; tier D is blocked', () => {
    expect(licenseGate({ tier: 'A', license: 'CC0-1.0' }, 'public')).toMatchObject({ allowed: true, reason: null });
    expect(licenseGate({ tier: 'B', license: 'NC' }, 'public')).toMatchObject({ allowed: true, reason: 'non-commercial' });
    expect(licenseGate({ tier: 'A', license: 'CC BY-NC-SA 4.0' }, 'public')).toMatchObject({ allowed: true, reason: 'non-commercial' });
    expect(D_ON_PUBLIC).toBe('blocked');
    expect(licenseGate({ tier: 'D' }, 'public')).toMatchObject({ allowed: false, reason: 'unconfirmed' });
    expect(licenseGate({}, 'public')).toMatchObject({ allowed: false, tier: 'D' });
  });
  it('reads a non-commercial license without false alarms', () => {
    for (const l of ['CC BY-NC 4.0', 'CC-BY-NC-ND-4.0', 'NC', 'NC API', 'non-commercial', 'Noncommercial research', 'uz necomercial']) expect(isNonCommercialLicense(l), l).toBe(true);
    for (const l of ['ODbL-1.0', 'CC BY 4.0', 'CC0-1.0', 'Licence Ouverte 2.0', 'NCSA', 'public domain', '', null, undefined]) expect(isNonCommercialLicense(l), String(l)).toBe(false);
  });
  it('the stricter profile wins between the build and the project', () => {
    expect(stricterProfile('public', 'commercial')).toBe('commercial');
    expect(stricterProfile('commercial', 'public')).toBe('commercial');
    expect(stricterProfile('public', 'public', null)).toBe('public');
    expect(profileOfUse('commercial')).toBe('commercial');
    expect(profileOfUse('noncommercial')).toBe('public');
    expect(profileOfUse(undefined)).toBe('public');
  });
});
