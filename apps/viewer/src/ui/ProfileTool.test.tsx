import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Map as MLMap } from 'maplibre-gl';
import { ProfileTool } from './ProfileTool';

describe('the profile tool', () => {
  it('opens with the keyboard way in: the centre as A, B disabled until A is set', () => {
    const map = { getTerrain: () => null, getCenter: () => ({ lng: 23.59, lat: 46.77 }) } as unknown as MLMap;
    const html = renderToStaticMarkup(<ProfileTool map={map} lang="en" color="#c62f36" onClose={() => {}} sources={[]} />);
    expect(html).toContain('role="dialog" aria-label="Terrain profile"');
    expect(html).toContain('>Center as point A</button>');
    expect(html).toMatch(/disabled="">Center as point B<\/button>/);
  });
});
