import { describe, expect, it } from 'vitest';
import { findKeys, SKIP } from './key-scan';

// The fake keys are assembled from pieces so this file does not trip the scan itself.
const google = 'AI' + 'za' + 'A'.repeat(35);
const aws = 'AK' + 'IA' + 'B'.repeat(16);
const gh = 'gh' + 'p_' + 'c'.repeat(36);

describe('key scan', () => {
  it('finds the common key shapes and hides the middle of the match', () => {
    const f = findKeys(`const k = '${google}';\nkey2 ${aws}\n${gh}`);
    expect(f.map((x) => x.rule)).toEqual(['google-api-key', 'aws-access-key', 'github-token']);
    expect(f.map((x) => x.line)).toEqual([1, 2, 3]);
    for (const x of f) expect(x.sample).toMatch(/^.{4}\.\.\..{2}$/);
  });
  it('finds a named secret with a long value, not a short or empty one, not a plain word', () => {
    expect(findKeys(`MAPTILER_API_KEY = "${'x1'.repeat(15)}"`).map((x) => x.rule)).toEqual(['named-secret']);
    expect(findKeys('apiKey: "short"')).toEqual([]);
    expect(findKeys('const token = nextToken();')).toEqual([]);
    expect(findKeys('the key to the map is the legend')).toEqual([]);
  });
  it('finds a private key header', () => {
    expect(findKeys('-----BEGIN ' + 'RSA PRIVATE KEY-----').map((x) => x.rule)).toEqual(['private-key']);
  });
  it('skips a line marked as an allowed example, and binaries and lock files', () => {
    expect(findKeys(`${google} // scan-keys: allow`)).toEqual([]);
    expect(SKIP.test('a/b/photo.webp')).toBe(true);
    expect(SKIP.test('apps/viewer/package-lock.json')).toBe(true);
    expect(SKIP.test('apps/viewer/src/main.tsx')).toBe(false);
  });
});
