// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error the page's plain module, vendored as is into the examples, carries no types
import { cardPanels } from './page/card-panels.js';

afterEach(() => { document.body.replaceChildren(); });

const stage = (image: Record<string, unknown>) => {
  document.body.innerHTML = '<div id="step-1"><div class="play-card-inner"></div></div>';
  cardPanels({ id: 'cluj-napoca/21-osm-cluj-v6', steps: [{ 'x-image': image }] }, 'en', { fill: (x: string) => x, shown: { all: false } });
  return document.querySelector('#step-1 .play-card-inner') as HTMLElement;
};

describe('a film in the step card', () => {
  it('plays muted, with controls, named and captioned; no credit in the card', async () => {
    const card = stage({ src: 'data/cheile-aiudului/gopro-b.mp4', alt: { en: 'The road through the gorge, filmed from the bike' }, credit: 'Own GoPro footage, 19 Oct 2024', caption: { en: 'My ride, Cheile Aiudului, 19 October 2024' } });
    await Promise.resolve();
    const film = card.querySelector('video') as HTMLVideoElement;
    expect(film).not.toBeNull();
    expect(film.getAttribute('src')).toBe('data/cheile-aiudului/gopro-b.mp4');
    expect(film.muted).toBe(true);
    expect(film.hasAttribute('controls')).toBe(true);
    expect(film.hasAttribute('autoplay')).toBe(false);
    expect(film.getAttribute('aria-label')).toBe('The road through the gorge, filmed from the bike');
    expect(card.querySelector('.ex-panel-dek')?.textContent).toBe('My ride, Cheile Aiudului, 19 October 2024');
    expect(card.textContent).not.toContain('GoPro footage');
    expect(card.querySelector('img')).toBeNull();
  });

  it('a still picture stays an image with its description', async () => {
    const card = stage({ src: 'data/cluj-napoca/view-1617.jpg', alt: { en: 'The 1617 view of the city' } });
    await Promise.resolve();
    expect(card.querySelector('img')?.getAttribute('alt')).toBe('The 1617 view of the city');
    expect(card.querySelector('video')).toBeNull();
  });
});
