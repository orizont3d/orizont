import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Home } from './Home';

const base = { places: [], days: {}, onPick: () => {}, onTour: () => {}, quakes: [], onWhen: () => {}, onShow: () => {} };

describe('Home: two ways in (3.13)', () => {
  it('has Explore and Story as the two entries, the story one only when the tour exists', () => {
    const html = renderToStaticMarkup(<Home lang="en" {...base} onScales={() => {}} />);
    expect(html).toContain('home-explore');
    expect(html).toContain('>Explore a place<');
    expect(html).toContain('Follow a story');
    expect(renderToStaticMarkup(<Home lang="en" {...base} />)).not.toContain('Follow a story');
  });
  it('speaks Romanian and keeps the footer links', () => {
    const html = renderToStaticMarkup(<Home lang="ro" {...base} onScales={() => {}} />);
    expect(html).toContain('Explorează un loc');
    expect(html).toContain('Urmărește o poveste');
    expect(html).toContain('Confidențialitate');
  });
  describe('the line "Your city too?"', () => {
    it('links the page in both languages and carries no date', () => {
      const en = renderToStaticMarkup(<Home lang="en" {...base} />);
      expect(en).toContain('<a href="about.html">Your city too? The code is open');
      expect(en).not.toMatch(/8 December|Thirty|30 days in|30 sample/);
      const ro = renderToStaticMarkup(<Home lang="ro" {...base} />);
      expect(ro).toContain('Codul e deschis');
      expect(ro).not.toMatch(/8 decembrie|Treizeci|30 de zile în/);
    });
  });
});
