// The visible texts of the components moved into the catalog, in both languages, as snapshots written BEFORE the
// move: a moved text that reads differently fails here.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullCard, MapLost } from '../ui/MapNotices';
import { ErrorNotice } from '../ui/ErrorNotice';
import { SiteFooter } from '../ui/SiteFooter';
import { summaryLine } from '../ui/format';
import { keepError } from '../core/errors';
import { viewshedNote } from '../ui/viewshed-note';
import { Compass } from '../ui/Compass';
import { ModePill } from '../ui/ModePill';
import type { Lang, Place, Theme } from '../core/types';

const LANGS: Lang[] = ['en', 'ro'];
const place = { name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' } } as unknown as Place;
const theme = { name: { en: 'Night', ro: 'Noapte' } } as unknown as Theme;

describe.each(LANGS)('visible texts (%s)', (lang) => {
  it('map notices', () => {
    expect(renderToStaticMarkup(<NullCard layer="Trees" place="Floresti" lang={lang} />)).toMatchSnapshot();
    expect(renderToStaticMarkup(<MapLost lang={lang} />)).toMatchSnapshot();
  });
  it('error notice', () => {
    keepError('boom', 1);
    expect(renderToStaticMarkup(<ErrorNotice lang={lang} />)).toMatchSnapshot();
  });
  it('site footer', () => {
    expect(renderToStaticMarkup(<SiteFooter lang={lang} />)).toMatchSnapshot();
  });
  it('summary line', () => {
    expect([0, 1, 2, 21].map((n) => summaryLine(place, theme, n, lang))).toMatchSnapshot();
  });
  it('map: viewshed note, compass, mode pill', () => {
    const spot = { label: 'Feleacu', eye: 1.6 };
    const infos = [
      { spot, error: 'no terrain', km2: null },
      { spot, km2: null },
      { spot, km2: 12.4, share: 0.31, mpp: 30, missing: 2 },
      { spot, km2: 12.4, share: 0.31, mpp: 30 },
    ];
    expect(infos.map((i) => viewshedNote(i as never, lang, 5))).toMatchSnapshot();
    expect(renderToStaticMarkup(<Compass bearing={30} lang={lang} />)).toMatchSnapshot();
    expect(renderToStaticMarkup(<ModePill current="explore" available={['explore', 'drive', 'walk', 'story']} lang={lang} onMode={() => {}} />)).toMatchSnapshot();
  });
});
