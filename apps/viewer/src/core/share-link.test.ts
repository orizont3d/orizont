import { describe, expect, it, vi } from 'vitest';
import { nativeShareFor, shareData, sharedView, storyShareUrl } from '@orizont3d/viewer/core/share-link';
import { INDEX_DESCRIPTION } from '../../scripts/seo-app';
import { readFileSync } from 'node:fs';

describe('the story\'s share address', () => {
  it('is the static page with the preview card, in the language of the visitor', () => {
    expect(storyShareUrl('https://example.org/?story=01-copacii-cluj&step=2', '01-copacii-cluj', 'ro')).toBe('https://example.org/zi/01-copacii-cluj/');
    expect(storyShareUrl('https://example.org/app/?story=x', 'x', 'en', '/app/')).toBe('https://example.org/app/zi/x/en/');
  });
  it('is null without a story, with an odd id or an address that is not one', () => {
    expect(storyShareUrl('https://example.org/', undefined, 'ro')).toBeNull();
    expect(storyShareUrl('https://example.org/', '../x', 'ro')).toBeNull();
    expect(storyShareUrl('nope', 'x', 'ro')).toBeNull();
  });
});

describe('what the system\'s sheet gets', () => {
  const base = { href: 'https://example.org/?place=cluj-napoca', lang: 'en' as const, place: 'Cluj-Napoca', product: 'MapTheClouds Map Stories' };
  it('its title and its page', () => {
    expect(shareData({ ...base, story: { id: '01-copacii-cluj', title: 'The trees of Cluj', day: 1 } })).toEqual({ title: 'The trees of Cluj', text: 'MapTheClouds Map Stories', url: 'https://example.org/zi/01-copacii-cluj/en/' });
  });
  it('no story, or a tour (no page): this view\'s own link', () => {
    expect(shareData(base)).toEqual({ title: 'MapTheClouds Map Stories', text: 'Cluj-Napoca', url: base.href });
    expect(shareData({ ...base, story: { id: 'tour-x', title: 'Tour', day: 0 } }).url).toBe(base.href);
  });
});

describe('the system\'s share sheet', () => {
  const data = { title: 't', text: 'x', url: 'https://example.org/' };
  it('is used on a touch device whose browser can share this', async () => {
    const share = vi.fn(async () => {});
    const go = nativeShareFor(data, { share, canShare: () => true }, true);
    expect(go).not.toBeNull();
    await go!();
    expect(share).toHaveBeenCalledWith(data);
  });
  it('is not used on a desktop, without the API, or when the browser cannot share this data (the panel opens)', () => {
    expect(nativeShareFor(data, { share: async () => {} }, false)).toBeNull();
    expect(nativeShareFor(data, {}, true)).toBeNull();
    expect(nativeShareFor(data, undefined, true)).toBeNull();
    expect(nativeShareFor(data, { share: async () => {}, canShare: () => false }, true)).toBeNull();
  });
});

describe('the page description', () => {
  it('no longer says "from Romania", in the page or in the build\'s tags', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/din România/);
    expect(INDEX_DESCRIPTION.en).not.toMatch(/Romania/);
    expect(INDEX_DESCRIPTION.ro).not.toMatch(/România/);
  });
});

// "← Stories" opens the list with `open=stories&from-story=<id>`; the reader's panels are not the view they share
describe('the shared view', () => {
  it('drops the reader\'s open panels and the way back from a story, keeps the rest as it was', () => {
    expect(sharedView('https://example.org/?place=cluj-napoca&open=stories&from-story=18-null-cluj&l=en&m=relief,nume')).toBe('https://example.org/?place=cluj-napoca&l=en&m=relief,nume');
    expect(sharedView('https://example.org/?place=cluj-napoca&cam=23.6,46.77,12,0,0&open=layers')).toBe('https://example.org/?place=cluj-napoca&cam=23.6,46.77,12,0,0');
    expect(sharedView('https://example.org/?place=floresti&m=relief')).toBe('https://example.org/?place=floresti&m=relief');
    expect(sharedView('not a link')).toBe('not a link');
  });
  it('the share panel and the hud\'s copy use it', () => {
    for (const f of ['../ui/SharePanel.tsx', '../ui/TopHud.tsx']) expect(readFileSync(new URL(f, import.meta.url), 'utf8')).toMatch(/sharedView\(/);
  });
});
