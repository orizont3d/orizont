// The noise that comes from what we hand MapLibre.
// - `circle-11` and `wood-pattern`: named by OpenFreeMap's `dark` style, absent from its sprite; a transparent 1 px
//   image answers them (nothing drawn, as before), and only them.
// - the glyph 404s of "EB Garamond Medium,Noto Sans Regular" (Cyrillic, 1024-1279): a stack that starts with one of our
//   faces asks the server for the fonts after ours; the Latin ranges are drawn from our files and never asked.
import { describe, expect, it, vi } from 'vitest';
import { serveDonuts, SPRITE_GAPS } from './donut-icons';
import { FACE_FALLBACK, faceGlyphTransformRequest, faceGlyphUrl } from './face-glyphs';
import { turisticTransformRequest } from './turistic/glyphs';
import { harta1918TransformRequest } from './harta1918/glyphs';

describe('the images the basemap\'s sprite does not have', () => {
  const served = () => {
    let serve: ((id: string) => void) | null = null;
    const m = { hasImage: vi.fn(() => false), addImage: vi.fn(), setMissingStyleImageResolver: (r: (id: string) => void) => { serve = r; }, on: vi.fn() };
    serveDonuts(m as never);
    return { m, serve: serve! };
  };
  it('circle-11 and wood-pattern get a transparent 1 px image', () => {
    const { m, serve } = served();
    serve('circle-11'); serve('wood-pattern');
    expect(m.addImage).toHaveBeenCalledTimes(2);
    for (const [id, img] of m.addImage.mock.calls as unknown as [string, { width: number; height: number; data: Uint8Array }][]) {
      expect(SPRITE_GAPS.has(id)).toBe(true);
      expect([img.width, img.height]).toEqual([1, 1]);
      expect([...img.data]).toEqual([0, 0, 0, 0]);
    }
  });
  it('any other unknown image is left to warn (a gap of ours is never hidden)', () => {
    const { m, serve } = served();
    serve('some-icon-we-forgot');
    expect(m.addImage).not.toHaveBeenCalled();
  });
});

describe('the glyphs of a stack that starts with our own face', () => {
  const base = 'https://tiles.openfreemap.org/fonts';
  it('a range our face does not cover goes to the fonts after ours, on the same server', () => {
    expect(faceGlyphUrl(`${base}/EB%20Garamond%20Medium%2CNoto%20Sans%20Regular/1024-1279.pbf`)).toBe(`${base}/Noto%20Sans%20Regular/1024-1279.pbf`);
    expect(faceGlyphUrl(`${base}/EB Garamond Italic,Noto Sans Italic/880-1023.pbf`)).toBe(`${base}/Noto%20Sans%20Italic/880-1023.pbf`);
    // nothing after ours: the server's face
    expect(faceGlyphUrl(`${base}/Caveat%20Medium/1024-1279.pbf`)).toBe(`${base}/${encodeURIComponent(FACE_FALLBACK)}/1024-1279.pbf`);
    // the mirror's base and a query are kept
    expect(faceGlyphUrl('https://data.example.org/v1/fonts/EB%20Garamond%20Medium%2CNoto%20Sans%20Regular/1024-1279.pbf?v=2')).toBe('https://data.example.org/v1/fonts/Noto%20Sans%20Regular/1024-1279.pbf?v=2');
  });
  it('every other stack and resource is left alone', () => {
    expect(faceGlyphUrl(`${base}/Noto%20Sans%20Regular/0-255.pbf`)).toBeNull();
    expect(faceGlyphUrl(`${base}/Noto%20Sans%20Regular%2CEB%20Garamond%20Medium/0-255.pbf`)).toBeNull();
    expect(faceGlyphTransformRequest(`${base}/EB%20Garamond%20Medium/1024-1279.pbf`, 'Tile')).toBeUndefined();
    expect(faceGlyphTransformRequest('https://example.org/style.json', 'Style')).toBeUndefined();
  });
  it('the map\'s chain: the tourist and 1918 faces first, as before; ours after', () => {
    const chain = (u: string) => turisticTransformRequest(u, 'Glyphs', '/') ?? harta1918TransformRequest(u, 'Glyphs', '/') ?? faceGlyphTransformRequest(u, 'Glyphs');
    expect(chain(`${base}/EB%20Garamond%20Medium%2CNoto%20Sans%20Regular/1024-1279.pbf`)).toEqual({ url: `${base}/Noto%20Sans%20Regular/1024-1279.pbf` });
    expect(chain(`${base}/Inter%20Regular/0-255.pbf`)?.url).toBe('/fonts/Inter%20Regular/0-255.pbf');
    expect(chain(`${base}/Noto%20Sans%20Bold/0-255.pbf`)).toBeUndefined();
  });
});
