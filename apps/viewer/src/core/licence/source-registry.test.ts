import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readSourceRegistry, statsOf, withEvidence } from './source-registry';

const dir = mkdtempSync(join(tmpdir(), 'evidence-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const plain = readSourceRegistry();
const first = plain.sources[0];

describe('the source registry with its evidence', () => {
  it('without an evidence file it is the registry, and its figures are the ones counted from its sources', () => {
    expect(plain.sources.length).toBeGreaterThan(100);
    expect(statsOf(plain.sources)).toEqual(plain.stats);
  });

  it('the evidence replaces only its own fields, of its own source', () => {
    const file = join(dir, 'evidence.json');
    writeFileSync(file, JSON.stringify({ sources: { [first.id]: { verifiedAt: '2026-01-02', verifiedBy: 'someone', licenceNote: 'read' } } }));
    const got = readSourceRegistry({ evidence: file });
    expect(got.sources[0]).toEqual({ ...first, verifiedAt: '2026-01-02', verifiedBy: 'someone', license: { ...first.license, note: 'read' } });
    expect(got.sources.slice(1)).toEqual(plain.sources.slice(1));
    expect(got.stats).toEqual(statsOf(got.sources));
    expect(got.stats.digest).not.toBe(plain.stats.digest);
  });

  it('a source of your own is added whole', () => {
    const got = withEvidence(plain, { sources: {}, added: [{ ...first, id: 'my-source' }] });
    expect(got.stats.count).toBe(plain.stats.count + 1);
    expect(got.sources.at(-1)!.id).toBe('my-source');
  });

  it('FAILS on an unknown id, on a field of the registry, on a source it already has and on a missing file', () => {
    expect(() => withEvidence(plain, { sources: { nowhere: {} } })).toThrow(/nowhere: not in the registry/);
    expect(() => withEvidence(plain, { sources: { [first.id]: { tier: 'A' } as object } })).toThrow(/tier: not evidence/);
    expect(() => withEvidence(plain, { sources: {}, added: [first] })).toThrow(/already in the registry/);
    expect(() => readSourceRegistry({ evidence: join(dir, 'missing.json') })).toThrow(/is not there/);
  });
});
