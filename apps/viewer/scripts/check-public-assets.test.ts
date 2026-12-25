// The served folders of the public build: only what the shipped pages ask for, fail-closed
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assetProblems, FOLDERS } from './check-public-assets-lib.mjs';

let dist = '';
const put = (rel: string, body = 'x') => { mkdirSync(dirname(join(dist, rel)), { recursive: true }); writeFileSync(join(dist, rel), body); };
const fixture = () => {
  dist = mkdtempSync(join(tmpdir(), 'assets-'));
  for (const d of FOLDERS) mkdirSync(join(dist, d), { recursive: true });
  put('assets/index-abc.js', `const t='textures/earth-day.jpg',f='fonts/{fontstack}/{range}.pbf';${'x'.repeat(2000)}`);
  put('index.html', '<meta property="og:image" content="https://example.org/og/opencity-card.png">');
  put('textures/earth-day.jpg'); put('textures/CREDITS.md'); put('og/opencity-card.png');
  put('fonts/inter/0-255.pbf'); put('fonts/inter/OFL.txt'); put('films/ziua15/index.html'); put('films/ziua15/assets/a.js');
};
afterEach(() => { if (dist) rmSync(dist, { recursive: true, force: true }); });

describe('the served folders of the public build', () => {
  it('passes when every file is asked for (named, built from a template, a credit file)', () => {
    fixture();
    const r = assetProblems(dist, { films: ['ziua15'] });
    expect(r.fails).toEqual([]);
    expect(r.unasked).toEqual([]);
  });
  it.each([
    ['textures/unused.jpg', 'not asked for by any shipped page: textures/unused.jpg'],
    ['music/track.mp3', 'an audio file'],
    ['clip/sound.wav', 'an audio file'],
    ['geo/ride.gpx', 'a private or working file'],
    ['films/ziua99/index.html', 'a film no shipped story plays: films/ziua99/index.html'],
    ['lab/x.json', 'a folder no rule knows: lab/'],
  ])('fails on %s', (rel, expect_) => {
    fixture(); put(rel);
    const r = assetProblems(dist, { films: ['ziua15'] });
    expect(r.fails.join('\n')).toContain(expect_);
  });
  it('lists the unasked files (the build drops them) and fails on a link', () => {
    fixture(); put('space/planets/saturn-ring.png'); symlinkSync(join(dist, 'og/opencity-card.png'), join(dist, 'og/card-link.png'));
    const r = assetProblems(dist, { films: ['ziua15'] });
    expect(r.unasked).toEqual(['space/planets/saturn-ring.png']);
    expect(r.fails.join('\n')).toContain('a link in the build: og/card-link.png');
  });
  it('fail-closed: no build, a served folder missing, an empty corpus', () => {
    expect(assetProblems('/nonexistent/dist').fails[0]).toMatch(/no build/);
    fixture(); rmSync(join(dist, 'icons'), { recursive: true });
    expect(assetProblems(dist, { films: ['ziua15'] }).fails.join('\n')).toContain('a served folder is missing from the build: icons/');
    rmSync(dist, { recursive: true }); dist = mkdtempSync(join(tmpdir(), 'assets-'));
    for (const d of FOLDERS) mkdirSync(join(dist, d), { recursive: true });
    expect(assetProblems(dist).fails.join('\n')).toContain('the corpus of shipped text is empty');
  });
});
