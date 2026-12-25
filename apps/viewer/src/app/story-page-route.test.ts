// @vitest-environment happy-dom
// A day's link opens the examples' story page on a page of its own; what is the app's own there is only the loading,
// the link and the way back (app/story-page-route.ts).
import { describe, expect, it } from 'vitest';
import { storyPageRoute } from '../core/story-page-flag';
import { missingFlags, stepHash, storyHeader, storyPageBack, storyPageLink, storyPageStart } from './story-page-route';
import { allStepsAsked } from '../core/all-steps';
import { storyLinkFrom } from './use-story-page-nav';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('the story page route', () => {
  it('a day\'s link opens the page; the app\'s own links stay with the app', () => {
    for (const pub of [false, true]) {
      expect(storyPageRoute('?story=02-liniile-cluj', pub)).toBe('02-liniile-cluj');
      expect(storyPageRoute('?story=02-liniile-cluj&f=story-ca-exemplele', pub)).toBe('02-liniile-cluj');
      expect(storyPageRoute('?place=cluj-napoca', pub)).toBeNull();
      for (const own of ['export=x', 'cut=x', 'clipAt=3', 'cover=1', 'play=x', 'zi=all', 'studio=a', 'shared=1', 'tour=cluj-napoca'])
        expect(storyPageRoute(`?story=02-liniile-cluj&${own}`, pub), own).toBeNull();
    }
    // the old Story: a dev build only
    expect(storyPageRoute('?story=02-liniile-cluj&f=story-vechi', false)).toBeNull();
    expect(storyPageRoute('?story=02-liniile-cluj&f=story-vechi', true)).toBe('02-liniile-cluj');
  });

  it('the page keeps the story, its step from 1, the language and the switches; the app\'s map state goes', () => {
    const app = '?place=cluj-napoca&theme=noapte&m=transport&cam=23.5,46.7,14,90,55&t=2026-11-02T21:00&story=02-liniile-cluj&s=2&f=story-ca-exemplele';
    expect(storyPageLink(app, '02-liniile-cluj', 'ro', 1)).toBe('?story=02-liniile-cluj&s=2&l=ro&f=story-ca-exemplele');
    expect(storyPageLink(app, '02-liniile-cluj', 'en', 0)).toBe('?story=02-liniile-cluj&l=en&f=story-ca-exemplele');
  });

  it('the step in the link is one convention in both hosts: `s` from 1 and the library\'s own #step-N, from 1', () => {
    expect(stepHash(0)).toBe('');
    expect(stepHash(4)).toBe('#step-5');
    expect(storyPageLink('?story=18-null-cluj&s=5&l=en&f=story-ca-exemplele', '18-null-cluj', 'en', 5) + stepHash(5)).toBe('?story=18-null-cluj&s=6&l=en&f=story-ca-exemplele#step-6');
  });

  it('the app\'s header: its brand and the way back to the stories, in the page\'s language, the page under it', () => {
    const en = storyHeader(document, 'en', '?place=cluj-napoca');
    expect(en.tagName).toBe('HEADER');
    const a = en.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('?place=cluj-napoca');
    expect(a.textContent?.trim()).toBe('\u2190 Stories');
    expect(a.getAttribute('aria-label')).toBe('Back to the stories');
    const ro = storyHeader(document, 'ro', '?place=cluj-napoca').querySelector('a')!;
    expect(ro.textContent?.trim()).toBe('\u2190 Povești');
    expect(ro.getAttribute('aria-label')).toBe('Înapoi la povești');
    const css = readFileSync(join(import.meta.dirname, 'story-page-header.css'), 'utf8');
    // the page in a box under the header (its fixed parts placed in it), the whole window again in the Video
    expect(css).toMatch(/:root\.oc-story-page:not\(\.is-story-video\):not\(\[data-clip\]\) body \{ position: fixed; inset: var\(--oc-header\) 0 0 0;[^}]*contain: layout; overflow: visible; \}/);
    // (the app's body hides its overflow, index.css: the header above the body's box was clipped, an empty bar)
    const app = readFileSync(join(import.meta.dirname, '../index.css'), 'utf8');
    expect(app).toMatch(/\nbody \{[^}]*overflow: hidden;/);
    expect(css).toMatch(/:root\.is-story-video \.oc-story-header, :root\[data-clip\] \.oc-story-header \{ display: none; \}/);
    // the header's surface is the page's one card surface; its link a 44 px target
    expect(css).toMatch(/background: var\(--sp-panel\); color: var\(--sp-fg\);/);
    expect(css).toMatch(/min-height: 44px/);
  });

  it('in the app the header is the only way back: the page shows none of its own; the scene\'s plugs as the examples pass them', () => {
    const route = readFileSync(join(import.meta.dirname, 'story-page-route.ts'), 'utf8');
    expect(route).toContain('openStoryPage({ scene, raw, place: layers, lang, backHref: false, ...scenePlugs })');
    // the page passes no link to the library then (its page.js draws "Stories" only for a backHref)
    const page = readFileSync(join(import.meta.dirname, '../../../../packages/story-scene/vendor/maplibre-story/layout/story-page.js'), 'utf8');
    expect(page).toContain('backHref: backHref || undefined');
    const lib = readFileSync(join(import.meta.dirname, '../../../../packages/story-scene/vendor/maplibre-story/page.js'), 'utf8');
    expect(lib).toMatch(/if \(options\.backHref\) \{\s*const a = h\('a', \{ class: 'play-back'/);
  });

  it('the scene\'s map follows its box: the header mounts before it, and MapLibre resizes on any change of its container', () => {
    const route = readFileSync(join(import.meta.dirname, 'story-page-route.ts'), 'utf8');
    expect(route.indexOf('document.body.prepend(storyHeader(')).toBeGreaterThan(0);
    expect(route.indexOf('document.body.prepend(storyHeader(')).toBeLessThan(route.indexOf("const mapEl = document.createElement('div')"));
    // MapLibre watches its container (a ResizeObserver: the header, DevTools opening or closing, the window), unless a map
    // turns it off: the scene's map (map/MapView.tsx) does not
    const ml = readFileSync(join(import.meta.dirname, '../../node_modules/maplibre-gl/dist/maplibre-gl-dev.mjs'), 'utf8');
    expect(ml).toContain('this._resizeObserver.observe(this._container)');
    expect(ml).toMatch(/if \(this\._trackResize && !this\._removed\) \{\s*this\.resize\(entries\);/);
    const view = readFileSync(join(import.meta.dirname, '../map/MapView.tsx'), 'utf8');
    expect(view).toContain('new MLMap({');
    expect(view).not.toMatch(/trackResize\s*:\s*false/);
  });

  // "← Stories" left the reader on the plain map, the list closed; it opens the place's list now, the story
  // focused in it, in both languages, and leaves the story's own switches behind
  it('the way back is the place\'s open Stories list, the story focused in it, EN and RO', () => {
    expect(storyPageBack('?story=01-copacii-cluj&l=en', 'cluj-napoca', '01-copacii-cluj')).toBe('?place=cluj-napoca&open=stories&from-story=01-copacii-cluj&l=en');
    expect(storyPageBack('?story=18-null-cluj&s=2&l=ro', 'cluj-napoca', '18-null-cluj')).toBe('?place=cluj-napoca&open=stories&from-story=18-null-cluj&l=ro');
    expect(storyPageBack('?story=30-generic-cluj&s=2&l=ro&f=story-ca-exemplele', 'cluj-napoca', '30-generic-cluj')).toBe('?place=cluj-napoca&open=stories&from-story=30-generic-cluj&l=ro&f=story-ca-exemplele');
    expect(storyPageBack('?place=floresti&story=09-urban-rural-floresti', 'floresti', '09-urban-rural-floresti')).toBe('?place=floresti&open=stories&from-story=09-urban-rural-floresti');
    // the dev link to every step stays with the story
    expect(storyPageBack('?story=16-colaborativ-cluj&l=ro&all-steps=1', 'cluj-napoca', '16-colaborativ-cluj')).not.toContain('all-steps');
  });
  it('a story\'s own switches stay with it: open story 26, go back, open story 6, no apa-z26', () => {
    // MissingFlags put its water switch in the link
    expect(missingFlags('?story=26-ape-cluj&l=en', { 'x-flags': ['apa-z26'] })).toEqual(['apa-z26']);
    const day26 = '?story=26-ape-cluj&l=en&f=apa-z26';
    expect(storyPageLink(day26, '26-ape-cluj', 'en', 0, ['apa-z26'])).toBe('?story=26-ape-cluj&l=en&f=apa-z26');
    // back to the list: the switch stays behind (another switch, `conturi`, stays)
    const back = storyPageBack(`${day26},conturi`, 'cluj-napoca', '26-ape-cluj');
    expect(back).toBe('?place=cluj-napoca&open=stories&from-story=26-ape-cluj&l=en&f=conturi');
    const day6 = storyLinkFrom(`?story=06-vintage-cluj&place=cluj-napoca&l=en&f=conturi`, []);
    expect(day6).not.toContain('apa-z26');
    // even from a link that still carried it, the list's link and the page's own link drop it
    expect(storyLinkFrom('?story=06-vintage-cluj&l=en&f=apa-z26,conturi', [])).toBe('?story=06-vintage-cluj&l=en&f=conturi');
    expect(storyPageLink('?story=06-vintage-cluj&l=en&f=apa-z26', '06-vintage-cluj', 'en', 9, [])).toBe('?story=06-vintage-cluj&s=10&l=en');
  });

  it('the story\'s own switches (x-flags) not yet in the link are named, the rest left alone', () => {
    expect(missingFlags('?f=story-ca-exemplele', { 'x-flags': ['zi20-tabla'] })).toEqual(['zi20-tabla']);
    expect(missingFlags('?f=story-ca-exemplele,zi20-tabla', { 'x-flags': ['zi20-tabla'] })).toEqual([]);
    expect(missingFlags('?f=story-ca-exemplele', { 'x-flags': ['BAD flag', 3] })).toEqual([]);
    expect(missingFlags('?f=story-ca-exemplele', {})).toEqual([]);
  });

  it('the scene engine and the page load as one module graph (the examples\' files, through the app\'s bundler)', async () => {
    const host = await import('@od/story-scene/scene/host');
    const page = await import('@orizont3d/maplibre-story/layout/story-page.js');
    expect(typeof host.mountScene).toBe('function');
    expect(typeof page.openStoryPage).toBe('function');
  }, 60_000);
});

// `s` counts the steps the reader sees (the Video's and the checked ones), the dev link shows every step
describe('the steps of the story page', () => {
  it('`s` is a step among the steps shown, kept in their count', () => {
    expect(storyPageStart(undefined, 6)).toBe(0);
    expect(storyPageStart(2, 6)).toBe(2);
    expect(storyPageStart(9, 6)).toBe(5);   // a link past the steps shown opens the last one, never a hidden one
    expect(storyPageStart(-1, 6)).toBe(0);
    expect(storyPageStart(3, 0)).toBe(0);
  });
  it('the dev link to every step is `all-steps=1`, kept as the reader moves in a dev build', () => {
    expect(allStepsAsked('?story=16-colaborativ-cluj&all-steps=1')).toBe(true);
    expect(allStepsAsked('?story=16-colaborativ-cluj&all-steps=0')).toBe(false);
    expect(allStepsAsked('?story=16-colaborativ-cluj')).toBe(false);
    expect(storyPageLink('?story=16-colaborativ-cluj&all-steps=1', '16-colaborativ-cluj', 'ro', 2)).toBe('?story=16-colaborativ-cluj&s=3&l=ro&all-steps=1');
    expect(storyPageLink('?story=16-colaborativ-cluj', '16-colaborativ-cluj', 'ro', 2)).toBe('?story=16-colaborativ-cluj&s=3&l=ro');
  });
});
