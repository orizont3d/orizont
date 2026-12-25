// The launch check of the link previews (scripts/check-public-og.mjs).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error a plain .mjs script, no types
import { ogImages, ogProblems } from './check-public-og.mjs';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync as mk, mkdtempSync as mkt, writeFileSync as wf, rmSync as rm } from 'node:fs';
import { tmpdir as td } from 'node:os';
import { join as j } from 'node:path';

const O = 'https://stories.maptheclouds.com';
const og = (u: string) => `<html><head><meta property="og:image" content="${u}"></head></html>`;
let dir = '';
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = ''; });
function build(withImage: boolean, img = `${O}/og/opencity-card.png`) {
  dir = mkdtempSync(join(tmpdir(), 'og-'));
  const page = withImage ? og(img) : '<html></html>';
  writeFileSync(join(dir, 'index.html'), page);
  for (const p of ['zi/01-copacii-cluj', 'zi/01-copacii-cluj/en', 'zi/recap']) mkdirSync(join(dir, p), { recursive: true });
  writeFileSync(join(dir, 'zi/01-copacii-cluj/index.html'), page);
  writeFileSync(join(dir, 'zi/01-copacii-cluj/en/index.html'), page);
  writeFileSync(join(dir, 'robots.txt'), ''); writeFileSync(join(dir, 'sitemap.xml'), '');
  return dir;
}

describe('the link previews of the launch build (L1)', () => {
  it('reads the og:image addresses of a page', () => {
    expect(ogImages(og('https://x.org/a.png'))).toEqual(['https://x.org/a.png']);
  });
  it('passes when the start page and each story page, ro and en, carry an image on the site', () => {
    expect(ogProblems(build(true), O)).toEqual({ pages: 3, problems: [] });
  });
  it('fails without the images (a build without SITE_URL)', () => {
    expect(ogProblems(build(false), O).problems).toEqual(['index.html: no og:image', 'zi/01-copacii-cluj/index.html: no og:image', 'zi/01-copacii-cluj/en/index.html: no og:image']);
  });
  it('fails when the image is on another site (a staging address in a launch build)', () => {
    expect(ogProblems(build(true, 'https://staging.example/og/opencity-card.png'), O).problems[0]).toMatch(/not on https:\/\/stories\.maptheclouds\.com/);
  });
});

describe('check-public-og.mjs on the command line', () => {
  // the script is copied under a folder with a space in its name: the old `file://${argv[1]}` guard ran nothing there
  const root = mkt(j(td(), 'og gate '));
  const script = j(root, 'a b', 'check-public-og.mjs');
  mk(j(root, 'a b'), { recursive: true });
  copyFileSync(j(__dirname, 'check-public-og.mjs'), script);
  const dist = j(root, 'dist');
  mk(dist, { recursive: true });
  wf(j(dist, 'index.html'), '<meta property="og:image" content="https://stories.example.org/og.png">');
  const run = (env: Record<string, string>) => spawnSync(process.execPath, [script, dist], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });
  it('without SITE_URL: exit 1 and says so (removing the input fails the gate)', () => {
    const r = run({});
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/og: FAIL, SITE_URL is unset/);
  });
  it('with an unparseable SITE_URL: exit 1', () => { expect(run({ SITE_URL: 'not a url' }).status).toBe(1); });
  it('without SITE_URL and with OD_LOCAL_CHECK=1: exit 0 but a loud SKIP', () => {
    const r = run({ OD_LOCAL_CHECK: '1' });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/og: SKIP .*NOT A LAUNCH CHECK/);
  });
  it('with SITE_URL it runs even from a path with a space (and fails on the missing story pages)', () => {
    const r = run({ SITE_URL: 'https://stories.example.org/' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/og: FAIL on https:\/\/stories\.example\.org/);
    rm(root, { recursive: true, force: true });
  });
});
