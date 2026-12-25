import { describe, expect, it } from 'vitest';
import { checkDigest, digestOf, unavailableText } from './file-digest';

const bytes = new TextEncoder().encode('abc');
// SHA-256("abc") = ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad (FIPS 180-4 test vector)

describe('file digest', () => {
  it('is the first 16 hex characters of the SHA-256 (the FIPS 180-4 vector for "abc")', async () => {
    expect(await digestOf(bytes)).toBe('ba7816bf8f01cfea');
    expect(await digestOf(bytes, 8)).toBe('ba7816bf');
  });
  it('accepts a file that matches, in either letter case', async () => {
    expect(await checkDigest(bytes, 'ba7816bf8f01cfea')).toEqual({ ok: true });
    expect(await checkDigest(bytes, 'BA7816BF8F01CFEA')).toEqual({ ok: true });
  });
  it('rejects a file that changed', async () => {
    expect(await checkDigest(new TextEncoder().encode('abd'), 'ba7816bf8f01cfea')).toEqual({ ok: false, reason: 'changed' });
  });
  it('says so when the manifest has no usable digest', async () => {
    expect(await checkDigest(bytes, undefined)).toEqual({ ok: false, reason: 'bad-digest' });
    expect(await checkDigest(bytes, 'xyz')).toEqual({ ok: false, reason: 'bad-digest' });
  });
  it('gives a reason in both languages, nothing when the file is fine', () => {
    expect(unavailableText({ ok: true }, 'en')).toBeNull();
    expect(unavailableText({ ok: false, reason: 'changed' }, 'en')).toBe('Layer unavailable: the file changed since the data was checked');
    expect(unavailableText({ ok: false, reason: 'changed' }, 'ro')).toMatch(/^Strat indisponibil: /);
  });
});
