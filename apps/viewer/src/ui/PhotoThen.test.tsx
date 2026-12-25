import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Map as MLMap } from 'maplibre-gl';
import { PhotoThen } from './PhotoThen';
import type { OldPhoto } from '../core/types';

const photo: OldPhoto = { id: 'teatrul-national-1931', title: { ro: 'Teatrul National, 1931', en: 'The National Theatre, 1931' }, year: '1931', url: 'data/cluj-napoca/photos/fortepan-6198.jpg', width: 1920, height: 1282, credit: 'FORTEPAN / Gyöngyi', license: 'CC BY-SA 3.0', source: 'https://fortepan.hu/hu/photos/?id=6198', points: [] };

describe('then and now', () => {
  it('shows the photo with its credit and licence, and how to match points; no camera before 4 points', () => {
    const map = { once: () => {}, off: () => {} } as unknown as MLMap;
    const html = renderToStaticMarkup(<PhotoThen map={map} lang="en" photos={[photo]} onClose={() => {}} />);
    expect(html).toContain('role="dialog" aria-label="Then and now"');
    expect(html).toContain('FORTEPAN / Gyöngyi, 1931, CC BY-SA 3.0');
    expect(html).toContain('alt="The National Theatre, 1931"');
    expect(html).not.toContain('See from where the photographer stood');
  });
});
