import { describe, expect, it } from 'vitest';
import { decodeLook, encodeLook } from './look-link';

describe('"remix this": the tuned look in the link', () => {
  it('round-trips the fx, palette, ui and sky, diacritics included', () => {
    const look = { fx: { bloom: { enabled: true, strength: 0.7 } }, palette: { accent: '#ff5fa8' }, ui: { sun: '#e8a040' }, sky: { day: { sky: '#3d7bc4' } } };
    expect(decodeLook(encodeLook(look))).toEqual(look);
    expect(decodeLook(encodeLook({ fx: { techOverlay: { title: 'Felinarele din Mănăștur' } } }))).toEqual({ fx: { techOverlay: { title: 'Felinarele din Mănăștur' } } });
  });

  it('never takes the basemap overrides or anything malformed from a link', () => {
    expect(decodeLook(encodeLook({ basemap: { overrides: [{ match: '(a+)+$' }] } } as never))).toBeNull();
    expect(decodeLook('not-base64!')).toBeNull();
    expect(decodeLook(btoa('[1,2]'))).toBeNull();
    expect(decodeLook(null)).toBeNull();
  });
});
