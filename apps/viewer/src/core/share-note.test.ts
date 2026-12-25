import { describe, expect, it } from 'vitest';
import type { OdModule } from './module';
import { shareNote, sourceNotices } from './share-note';
import type { Place } from './types';

const mod = (credit: string) => ({ credits: () => [credit] } as unknown as OdModule);
const place = { credits: { osm: { text: 'OSM', license: 'ODbL-1.0', tier: 'A' }, meteo: { text: 'Open-Meteo', license: 'CC BY-NC', tier: 'B' }, x: { text: 'X', license: '?' } } } as unknown as Place;

describe('what leaves the page when sharing (element 13)', () => {
  it('a link says it carries the view only; a file says it is public once posted', () => {
    expect(shareNote('link', 'en')).toMatch(/same view.*Nothing about you/);
    expect(shareNote('file', 'ro')).toMatch(/odată postat, imaginea e publică/);
  });

  it('adds each non-commercial or unconfirmed source in view once, none for open ones', () => {
    const n = sourceNotices([mod('osm'), mod('meteo'), mod('meteo'), mod('x'), undefined], place, 'en');
    expect(n).toEqual(['Non-commercial data, source Open-Meteo', 'License not confirmed yet, source X']);
    expect(shareNote('file', 'en', n)).toMatch(/with it\. Non-commercial data, source Open-Meteo\. License not confirmed yet, source X\.$/);
    expect(sourceNotices([mod('osm')], place, 'en')).toEqual([]);
  });
});
