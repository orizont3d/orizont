import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BuildingCard } from './BuildingCard';

describe('the building card (points 29, 83)', () => {
  it('names the building, says what is known and, Fix on OSM on at launch, sends a non-OSM building to its source; Previous / Next with several', () => {
    const html = renderToStaticMarkup(<BuildingCard props={{ id: 'ov/1015859', fp: 'ml', name: 'Herald Towers', h: 99.2, h_src: 'm', year: 1912 }} at={[-73.988, 40.749]} index={0} count={12} lang="en" onPrev={() => {}} onNext={() => {}} onClose={() => {}} />);
    expect(html).toContain('aria-label="The building: Herald Towers"');
    expect(html).toContain('99.2 m');
    expect(html).toContain('measured (level A)');
    expect(html).toContain('>Next building</button>');
    expect(html).toContain('1 of 12');
    expect(html).toContain('Not from OpenStreetMap: from Overture Maps Foundation.');
    expect(html).not.toContain('https://www.openstreetmap.org/edit#map=20/40.749000/-73.988000');
  });
  it('says plainly when the height is not known', () => {
    const html = renderToStaticMarkup(<BuildingCard props={{ id: 'ov/x', fp: 'osm' }} at={[23.59, 46.77]} index={0} count={1} lang="ro" onPrev={() => {}} onNext={() => {}} onClose={() => {}} />);
    expect(html).toContain('Clădire fără nume');
    expect(html).toContain('nu există informație de înălțime');
    expect(html).not.toContain('Clădirea următoare');
  });
});
