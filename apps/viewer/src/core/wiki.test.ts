// Reading the public answers of Wikipedia, Wikidata and Commons (shapes as the APIs return them).
import { describe, expect, it } from 'vitest';
import { commonsFile, geosearchUrl, pictureTier, readCommons, readEntity, readGeosearch, readSummary, summaryUrl, usablePicture } from './wiki';

describe('Wikipedia', () => {
  it('asks for the articles around a point and picks the nearest', () => {
    expect(geosearchUrl('ro', 23.58956, 46.76954)).toBe('https://ro.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=46.76954%7C23.58956&gsradius=250&gslimit=5&format=json&origin=*');
    expect(readGeosearch({ query: { geosearch: [{ title: 'Piața Unirii', dist: 61.2 }, { title: 'Biserica Sfântul Mihail', dist: 12.4 }] } })).toEqual({ title: 'Biserica Sfântul Mihail', dist: 12 });
    expect(readGeosearch({ query: { geosearch: [] } })).toBeNull();
    expect(readGeosearch(null)).toBeNull();
  });

  it('keeps the summary as given, with its link, item and Commons file', () => {
    expect(summaryUrl('en', 'St. Michael\'s Church, Cluj-Napoca')).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/St.%20Michael\'s%20Church%2C%20Cluj-Napoca'.replace(/%20/g, '_'));
    const s = readSummary({
      type: 'standard', title: 'Cetățuia', extract: 'Cetățuia este un deal în Cluj-Napoca.', description: 'deal în Cluj-Napoca', wikibase_item: 'Q12345', lang: 'ro',
      content_urls: { desktop: { page: 'https://ro.wikipedia.org/wiki/Cet%C4%83%C8%9Buia' } },
      thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Cetatuia_Cluj.jpg/320px-Cetatuia_Cluj.jpg' },
    });
    expect(s).toEqual({ title: 'Cetățuia', extract: 'Cetățuia este un deal în Cluj-Napoca.', description: 'deal în Cluj-Napoca', url: 'https://ro.wikipedia.org/wiki/Cet%C4%83%C8%9Buia', qid: 'Q12345', file: 'Cetatuia_Cluj.jpg', lang: 'ro' });
    expect(readSummary({ type: 'disambiguation', title: 'X', extract: 'y' })).toBeNull();
  });

  it('knows a Commons picture from a local one', () => {
    expect(commonsFile('https://upload.wikimedia.org/wikipedia/commons/7/7d/Some%20file.jpg')).toBe('Some file.jpg');
    expect(commonsFile('https://upload.wikimedia.org/wikipedia/en/thumb/1/1a/Logo.png/200px-Logo.png')).toBeNull();
    expect(commonsFile(undefined)).toBeNull();
    // As the API gives it today: another host and a tracking query.
    expect(commonsFile('https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Matia_Corvin_Statue_nov_2010.jpg/330px-Matia_Corvin_Statue_nov_2010.jpg?utm_source=ro.wikipedia.org')).toBe('Matia_Corvin_Statue_nov_2010.jpg');
    expect(commonsFile('https://upload.wikimedia.org/wikipedia/commons/4/4b/Matia_Corvin_Statue_nov_2010.jpg?utm_source=x')).toBe('Matia_Corvin_Statue_nov_2010.jpg');
  });
});

describe('Commons and Wikidata', () => {
  it('reads the author and the licence from the file metadata, without HTML', () => {
    expect(readCommons({ query: { pages: { '-1': { imageinfo: [{ thumburl: 'https://t/480px-x.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:X.jpg', extmetadata: { Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Ana">Ana  Pop &amp; Ion</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' } } }] } } } }))
      .toEqual({ thumb: 'https://t/480px-x.jpg', page: 'https://commons.wikimedia.org/wiki/File:X.jpg', author: 'Ana Pop & Ion', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0' });
    expect(readCommons({ query: { pages: { '-1': { missing: '' } } } })).toBeNull();
  });

  it('reads the description and the year of inception', () => {
    const json = { entities: { Q1: { descriptions: { en: { value: 'church in Cluj-Napoca' } }, claims: { P571: [{ mainsnak: { datavalue: { value: { time: '+1442-00-00T00:00:00Z' } } } }] } } } };
    expect(readEntity(json, 'Q1', 'ro')).toEqual({ description: 'church in Cluj-Napoca', inception: 1442 });
    expect(readEntity({ entities: { Q2: {} } }, 'Q2', 'en')).toEqual({ description: null, inception: null });
    expect(readEntity({}, 'Q3', 'en')).toBeNull();
  });
});

describe('The place card shows a Commons photo only with a known, non-NC licence', () => {
  it('pictureTier: A for Creative Commons and public domain names, B for NC, D for none or unknown', () => {
    for (const l of ['CC BY-SA 4.0', 'CC BY 2.0', 'CC0', 'CC-BY-SA-3.0', 'Public domain', 'PD-old-100', 'PDM']) expect(pictureTier(l), l).toBe('A');
    for (const l of ['CC BY-NC 4.0', 'CC BY-NC-SA 3.0', 'CC BY-NC-ND 2.0']) expect(pictureTier(l), l).toBe('B');
    for (const l of [null, undefined, '', 'Copyrighted free use', 'All rights reserved', 'Updated licence']) expect(pictureTier(l), String(l)).toBe('D');
  });
  it('usablePicture: kept at A, dropped with no licence, an NC one or an unknown one', () => {
    const pic = (licence: string | null) => ({ thumb: 'https://t/x.jpg', page: 'https://commons.wikimedia.org/wiki/File:X.jpg', author: 'Ana', licence, licenceUrl: null });
    expect(usablePicture(pic('CC BY-SA 4.0'))).toEqual(pic('CC BY-SA 4.0'));
    expect(usablePicture(pic(null))).toBeNull();
    expect(usablePicture(pic('CC BY-NC 4.0'))).toBeNull();
    expect(usablePicture(pic('Copyrighted free use'))).toBeNull();
    expect(usablePicture(null)).toBeNull();
  });
});
