// The public build's two rules on its words. The pure parts here; the check itself runs on dist-public
// (`node scripts/check-public-dist.mjs dist-public`, in `npm run check:public`).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { htmlWords, oldNameIn, placeholdersIn, wordProblems } from './check-public-words-lib.mjs';

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><title>${title}</title><style>section[lang] { margin: 0; }</style></head><body>${body}<script>const re = /^[A-Z]{2}$/; const a = x[I];</script></body></html>`;

describe('public build words', () => {
  it('fails on "Open City" written as two words, in a page and in a chunk', () => {
    const files = { 'terms.html': page('Terms of use | Open City', '<a href="./">Open City</a>'), 'assets/index-abc.js': 'const t={kicker:"Open City"}', 'og/cover.png': 'Open City' };
    const { oldName, placeholders } = wordProblems(files);
    expect(oldName).toHaveLength(2);
    expect(oldName[0]).toMatch(/^terms\.html \(2\): /);
    expect(oldName[1]).toMatch(/^assets\/index-abc\.js \(1\): /);
    expect(placeholders).toEqual([]);
  });

  it('is case-sensitive and keeps to word boundaries', () => {
    expect(oldNameIn('MapTheClouds Map Stories')).toEqual([]);
    expect(oldNameIn('an open city, with open city data')).toEqual([]);
    expect(oldNameIn('Open Citywide and ReOpen City')).toEqual([]);
    expect(oldNameIn('Welcome to Open City.')).toHaveLength(1);
    expect(oldNameIn('Open City')).toEqual([]);
  });

  it('fails on an unfilled placeholder in a page: [CUI], [DENUMIRE PFA], [NR. ORC]', () => {
    const files = { 'privacy.html': page('Privacy | MapTheClouds Map Stories', '<p>The controller is [DENUMIRE PFA], CUI [CUI], registered as [NR. ORC].</p>') };
    const { oldName, placeholders } = wordProblems(files);
    expect(oldName).toEqual([]);
    expect(placeholders).toEqual(['privacy.html: [DENUMIRE PFA] [CUI] [NR. ORC]']);
    expect(placeholdersIn('<meta name="description" content="By [CUI]">')).toEqual(['[CUI]']);
  });

  it('reads a page\'s text and attributes, not its scripts, styles or comments; and no file but the html ones', () => {
    expect(htmlWords(page('T', '<p>x</p>'))).not.toMatch(/\[/);
    expect(placeholdersIn('<!-- [TODO] --><p>a [link] and b[0]</p><script type="module">const m = s.match(/[A-Z]/)</script>')).toEqual([]);
    expect(wordProblems({ 'assets/vendor-x.js': 'const re=/[A-Z]/;a[B]=1', 'assets/index.css': 'a[data-X]{}' })).toEqual({ oldName: [], placeholders: [] });
  });

  it('passes on a clean build', () => {
    const files = { 'index.html': page('MapTheClouds Map Stories: open 3D maps of cities', '<h1>MapTheClouds Map Stories</h1>'), 'terms.html': page('Terms of use | MapTheClouds Map Stories', '<p>Accounts are not open yet.</p>'), 'assets/index-abc.js': 'const t={openCity:"MapTheClouds Map Stories"}' };
    expect(wordProblems(files)).toEqual({ oldName: [], placeholders: [] });
  });

  it('the static pages of the app pass both rules at their source', () => {
    const dir = new URL('../public/', import.meta.url);
    const pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
    expect(pages).toEqual(expect.arrayContaining(['terms.html', 'privacy.html', 'accessibility.html']));
    const files = Object.fromEntries(pages.map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]));
    expect(wordProblems(files)).toEqual({ oldName: [], placeholders: [] });
  });
});
