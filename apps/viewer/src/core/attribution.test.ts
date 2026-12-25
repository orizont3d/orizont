// The attribution line: a source's credit as a link, escaped, nothing for a source without a credit.
import { describe, expect, it } from 'vitest';
import { attributionOf } from './attribution';
import type { Place } from './types';

const place = {
  sources: { buildings: { kind: 'pmtiles', url: 'x', credit: 'overture' }, local: { kind: 'geojson', url: 'y', credit: 'city' }, bare: { kind: 'geojson', url: 'z' } },
  credits: { overture: { text: 'Overture Maps Foundation', license: 'ODbL-1.0', url: 'https://docs.overturemaps.org/attribution/' }, city: { text: 'Primaria <Cluj> & co', license: 'OGL-RO' } },
} as unknown as Place;

describe('attributionOf', () => {
  it('links the credit when it has a URL', () => {
    expect(attributionOf(place, 'buildings')).toBe('<a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps Foundation</a>');
  });
  it('escapes plain text and gives nothing without a credit or a source', () => {
    expect(attributionOf(place, 'local')).toBe('Primaria &lt;Cluj&gt; &amp; co');
    expect(attributionOf(place, 'bare')).toBeUndefined();
    expect(attributionOf(place, 'missing')).toBeUndefined();
  });
});
