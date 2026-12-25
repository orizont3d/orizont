// The proof check:public leaves for deploy-viewer.mjs.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain .mjs script without types
import { passProblems, stampProblem } from './check-public-pass.mjs';

const HEAD = 'a'.repeat(40);
const dist = { path: '/x/dist-public', stamp: 'aaaaaaaaa', files: 10, bytes: 1000 };
const pass = { sha: HEAD, dist: '/x/dist-public', stamp: 'aaaaaaaaa', files: 10, bytes: 1000 };

describe('passProblems', () => {
  it('no proof: a problem that names check:public', () => { expect(passProblems(null, { head: HEAD, dirty: false, dist })[0]).toMatch(/check:public has not passed/); });
  it('a proof for this HEAD and this folder: none', () => { expect(passProblems(pass, { head: HEAD, dirty: false, dist })).toEqual([]); });
  it('another HEAD, a dirty tree, another folder, a changed folder: each is a problem', () => {
    expect(passProblems(pass, { head: 'b'.repeat(40), dirty: false, dist })[0]).toMatch(/HEAD is bbbbbbbbb/);
    expect(passProblems(pass, { head: HEAD, dirty: true, dist })[0]).toMatch(/uncommitted/);
    expect(passProblems(pass, { head: HEAD, dirty: false, dist: { ...dist, path: '/y/dist' } })[0]).toMatch(/not on/);
    expect(passProblems(pass, { head: HEAD, dirty: false, dist: { ...dist, files: 11 } })[0]).toMatch(/changed after/);
  });
  it('outside a git checkout: a problem', () => { expect(passProblems(pass, { head: null, dirty: true, dist }).join(' ')).toMatch(/not a git checkout/); });
});

// A check passed on a new commit over the pages of an older build; the proof is refused for a build that is not
// this HEAD's, clean
describe('stampProblem: the build is this HEAD\'s', () => {
  it('the same commit: none', () => { expect(stampProblem('aaaaaaaaa', HEAD)).toBeNull(); });
  it('an older build, a dirty one, none, unknown, outside git: each a problem', () => {
    expect(stampProblem('bbbbbbbbb', HEAD)).toMatch(/the build is from bbbbbbbbb, HEAD is aaaaaaaaa/);
    expect(stampProblem('aaaaaaaaa-dirty', HEAD)).toMatch(/uncommitted/);
    expect(stampProblem(null, HEAD)).toMatch(/no commit stamp/);
    expect(stampProblem('unknown', HEAD)).toMatch(/no commit stamp/);
    expect(stampProblem('aa', HEAD)).toMatch(/the build is from/);
    expect(stampProblem('aaaaaaaaa', null)).toMatch(/not a git checkout/);
  });
  it('the deploy refuses a proof over an older build too', () => {
    expect(passProblems({ ...pass, stamp: 'bbbbbbbbb' }, { head: HEAD, dirty: false, dist: { ...dist, stamp: 'bbbbbbbbb' } }).join(' ')).toMatch(/the build is from bbbbbbbbb/);
  });
});
