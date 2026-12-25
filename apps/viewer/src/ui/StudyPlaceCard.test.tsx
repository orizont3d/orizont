import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudyPlaceCard } from './StudyPlaceCard';
import { studyCard } from '../core/study-place';

const card = studyCard(23.5899, 46.7697, [{ s: '1', name: 'Cluj-Napoca', county: 'CJ', level: 'oras', pop_2021: 1, centre: [23.59, 46.77], neighbours: 1 }], []);
const esc = (s: string) => s.replace(/"/g, '&quot;');

describe('StudyPlaceCard', () => {
  it('renders the name, the box, the four steps and the exact command (EN), as a labelled region with a close and a copy button', () => {
    const html = renderToStaticMarkup(<StudyPlaceCard lang="en" card={card} onClose={() => {}} />);
    expect(html).toContain('Study this place');
    expect(html).toContain(esc(card.command));
    expect(html).toContain('Cluj-Napoca');
    expect(html).toContain(card.bbox.join(', '));
    expect(html).toContain('not air temperature');
    expect((html.match(/<li>/g) ?? []).length).toBe(4);
    expect(html).toMatch(/<section[^>]*aria-labelledby/);
    expect(html).toContain('Copy the command');
    expect(html).toContain('>Close<');
    expect(html).toContain('Nothing runs from this page');
  });
  it('is Romanian with diacritics', () => {
    const html = renderToStaticMarkup(<StudyPlaceCard lang="ro" card={card} onClose={() => {}} />);
    expect(html).toContain('Studiază locul');
    expect(html).toContain('Copiază comanda');
    expect(html).toContain('Nimic nu rulează din această pagină');
  });
  it('an unnamed spot says the coordinates stand in; a registry place offers Open, in the language asked', () => {
    const blank = studyCard(-9.14, 38.72, null, []);
    expect(renderToStaticMarkup(<StudyPlaceCard lang="en" card={blank} onClose={() => {}} />)).toContain('the coordinates stand in for it');
    const ex = { ...card, existing: { id: 'cluj-napoca', name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' }, bbox: card.bbox, hasLst: true } };
    const html = renderToStaticMarkup(<StudyPlaceCard lang="en" card={ex} onClose={() => {}} onOpenExisting={() => {}} />);
    expect(html).toContain('already inside a place of the app');
    expect(html).toContain('with the heat layer');
    expect(html).toContain('>Open<');
  });
  it('the card offers no request for a place to be added', () => {
    for (const lang of ['en', 'ro'] as const) {
      const html = renderToStaticMarkup(<StudyPlaceCard lang={lang} card={card} onClose={() => {}} />);
      expect(html).not.toMatch(/Make a story here|Fă o poveste aici/i);
    }
  });
});
