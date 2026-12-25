import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HARTA1918_FACES, HARTA1918_FONTS, HARTA1918_RANGES, harta1918GlyphUrl, harta1918TransformRequest } from './glyphs';

const PUBLIC = new URL('../../../public/fonts/', import.meta.url);

describe('the 1918 map fonts (Old Standard TT + Libre Caslon Text, SIL OFL 1.1)', () => {
  it('every face has its glyph ranges (ș ț sit in 512-767, ő ű in 256-511), its WOFF2 and its licence file', () => {
    for (const name of Object.values(HARTA1918_FONTS)) {
      for (const r of HARTA1918_RANGES) expect(existsSync(new URL(`${encodeURIComponent(name)}/${r}.pbf`, PUBLIC)), `${name} ${r}`).toBe(true);
      const ofl = readFileSync(new URL(`${encodeURIComponent(name)}/OFL.txt`, PUBLIC), 'utf8');
      expect(ofl).toMatch(/SIL Open Font License, Version 1\.1/);
    }
    for (const f of HARTA1918_FACES) expect(existsSync(new URL(f.file.split('/').map(encodeURIComponent).join('/'), PUBLIC)), f.file).toBe(true);
  });
  it('sends our stacks to our files and leaves the others alone; a missing range falls back to the basemap face', () => {
    expect(harta1918GlyphUrl('https://tiles.example/fonts/Old%20Standard%20TT%20Bold/512-767.pbf', '/')).toBe('/fonts/Old%20Standard%20TT%20Bold/512-767.pbf');
    expect(harta1918GlyphUrl('https://tiles.example/fonts/Noto%20Sans%20Regular/512-767.pbf', '/')).toBeNull();
    expect(harta1918GlyphUrl('https://tiles.example/fonts/Libre%20Caslon%20Text%20Italic/1024-1279.pbf?x=1', '/')).toBe('https://tiles.example/fonts/Noto%20Sans%20Regular/1024-1279.pbf?x=1');
    expect(harta1918TransformRequest('https://tiles.example/fonts/Old%20Standard%20TT%20Bold/0-255.pbf', 'Tile', '/')).toBeUndefined();
  });
});
