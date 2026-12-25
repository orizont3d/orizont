// The public gate of the height licence switches (3D-GloBFP off until its licence is confirmed in writing).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { heightLicenceProblems, offSteps, readDataManifests } from './check-public-heights-lib.mjs';

const switches = JSON.parse(readFileSync(new URL('../src/core/licence-switches.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const global = (globfp: number) => ({ base: '_global/overture-buildings', files: [{ name: 'ro-1169-2026-11-18.0', h_src_n: { m: 353, l: 4342, ua: 30551, globfp, unknown: 63173 } }] });
const place = (globfp: number) => ({ buildings: { stats: { height_src_n: { m: 1, l: 2, ua: 28212, globfp, unknown: 3 } } } });

describe('check:public, height licences', () => {
  it('the committed switches: 3D-GloBFP off, Urban Atlas on', () => {
    expect(offSteps(switches)).toEqual(['globfp']);
  });

  it('fails when the planet buildings manifest counts 3D-GloBFP heights while the switch is off', () => {
    const p = heightLicenceProblems({ '_global/overture-buildings.json': global(475329) }, switches);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/^_global\/overture-buildings\.json ro-1169-2026-11-18\.0: 475329 heights from 'globfp' while its licence switch is off/);
  });

  it('fails on a place manifest too, and passes at 0 or with the switch on', () => {
    expect(heightLicenceProblems({ 'cluj-napoca/manifest.json': place(12) }, switches)).toHaveLength(1);
    expect(heightLicenceProblems({ 'cluj-napoca/manifest.json': place(0), '_global/overture-buildings.json': global(0) }, switches)).toEqual([]);
    expect(heightLicenceProblems({ '_global/overture-buildings.json': global(475329) }, { ua: true, globfp: true })).toEqual([]);
  });

  it('the same switch for Urban Atlas: off, its heights fail the gate', () => {
    expect(heightLicenceProblems({ 'cluj-napoca/manifest.json': place(0) }, { ua: false, globfp: false })[0]).toMatch(/28212 heights from 'ua'/);
  });

  it('reads the planet manifest and every place manifest (folders starting with _ are not served), and refuses a missing folder', () => {
    const d = mkdtempSync(join(tmpdir(), 'heights-'));
    mkdirSync(join(d, '_global')); mkdirSync(join(d, 'cluj-napoca')); mkdirSync(join(d, '_backup-x'));
    writeFileSync(join(d, '_global', 'overture-buildings.json'), JSON.stringify(global(0)));
    writeFileSync(join(d, 'cluj-napoca', 'manifest.json'), JSON.stringify(place(0)));
    writeFileSync(join(d, '_backup-x', 'manifest.json'), JSON.stringify(place(99)));
    expect(Object.keys(readDataManifests(d))).toEqual(['_global/overture-buildings.json', 'cluj-napoca/manifest.json']);
    expect(() => readDataManifests(join(d, 'none'))).toThrow(/no data folder/);
  });
});
