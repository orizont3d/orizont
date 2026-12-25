import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NoData, NO_DATA } from './NoData';
import { NullCard } from './MapNotices';

describe('the one "no data" form', () => {
  it('a title and the reason, in English and Romanian, never a bare "no data"', () => {
    const en = renderToStaticMarkup(<NoData lang="en" />);
    expect(en).toContain('<strong>No data here</strong>');
    expect(en).toContain('This layer has no source for this place yet.');
    expect(en).not.toMatch(/>no data</);
    const ro = renderToStaticMarkup(<NoData lang="ro" />);
    expect(ro).toContain('Nu sunt date aici');
    expect(ro).toMatch(/[ăîâșț]/);
  });
  it('names the source that was looked for, only when it is known', () => {
    expect(renderToStaticMarkup(<NoData lang="en" source="Open-Meteo" />)).toContain('Source looked for: Open-Meteo.');
    expect(renderToStaticMarkup(<NoData lang="en" />)).not.toContain('Source looked for');
    expect(renderToStaticMarkup(<NoData lang="en" why="Wikipedia did not answer." />)).toContain('Wikipedia did not answer.');
  });
  it('the layer notice uses the same title instead of NULL', () => {
    const html = renderToStaticMarkup(<NullCard layer="Trees" place="Manhattan" lang="en" />);
    expect(html).toContain(NO_DATA.en.title);
    expect(html).not.toContain('NULL');
  });
});
