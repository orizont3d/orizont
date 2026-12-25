import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ChartMore, { squarify } from './ChartMore';
import { yearFraction, magRadius } from '../core/hazard-charts';
import { envelope } from './ChartHazards';
import type { Series } from '@orizont3d/data/manifest';

const L = { ro: 'Minute', en: 'Minutes' };

describe('the new chart forms', () => {
  it('ordered: one bar per unit, the current one in the accent, every value in the text', () => {
    const s: Series = { id: 'o', kind: 'ordered', label: L, unit: 'min', x: ['A', 'B', 'C'], values: [9, 5, 2], current: 1 };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html.match(/<rect /g)).toHaveLength(3);
    expect(html.match(/class="bar accent"/g)).toHaveLength(1);
    expect(html).toContain('class="bar accent"');
    expect(html).toContain('aria-label="Minutes: A 9 min, B 5 min, C 2 min. The arrow keys step through the values, Home and End to the ends." tabindex="0"');
  });
  it('diverging: a zero line and signed values', () => {
    const s: Series = { id: 'd', kind: 'diverging', label: L, unit: '%', x: ['A', 'B'], values: [12, -4] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html).toContain('class="cursor"');
    expect(html).toContain('A +12 %, B -4 %');
  });
  it('slope: two moments, a line per unit', () => {
    const s: Series = { id: 's', kind: 'slope', label: L, unit: 'ha', moments: ['1975', '2020'], x: ['A', 'B'], from: [10, 20], values: [30, 25] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html.match(/<line /g)).toHaveLength(2);
    expect(html).toContain('1975 / 2020: A 10 ha / 30 ha, B 20 ha / 25 ha');
  });
  it('radial: the 24 hours on a clock, the peak hour named', () => {
    const s: Series = { id: 'r', kind: 'hours', form: 'radial', label: L, unit: null, x: Array.from({ length: 24 }, (_, i) => i), values: Array.from({ length: 24 }, (_, i) => (i === 22 ? 50 : 5)) };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html).toContain('<path');
    expect(html).toMatch(/class="chart-text accent"[^>]*>22</);
  });
  it('cumulative: "at least k" summed from the top, 100 % at the first', () => {
    const s: Series = { id: 'c', kind: 'categories', form: 'cumulative', label: L, unit: '%', x: ['0', '1', '2'], values: [20, 30, 50] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html).toContain('at least 0 100 %, at least 1 80 %, at least 2 50 %');
  });
  it('grid: 100 cells, the share in the accent', () => {
    const s: Series = { id: 'g', kind: 'categories', form: 'grid', label: L, unit: '%', x: ['a', 'b'], values: [72, 28] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="ro" />);
    expect(html.match(/<rect /g)).toHaveLength(100);
    expect(html.match(/class="bar accent"/g)).toHaveLength(72);
    expect(html).toContain('72 din 100');
  });
  it('grouped with showValues prints each value at the end of its bar, and only then', () => {
    const base: Series = { id: 'gr', kind: 'categories', form: 'grouped', label: L, unit: 'lei', x: ['2024', '2025'], values: [680, 644], values2: [462, 56] };
    const off = renderToStaticMarkup(<ChartMore series={base} lang="en" />);
    const on = renderToStaticMarkup(<ChartMore series={{ ...base, showValues: true }} lang="en" />);
    expect(on.match(/class="chart-text ui( muted)?">[0-9 ]+ lei</g)?.length).toBe(4);
    expect(on).toContain('644 lei');
    expect(off.match(/class="chart-text ui( muted)?">[0-9 ]+ lei</g)).toBeNull();
  });
  it('grouped and dumbbell: two values per row', () => {
    const g: Series = { id: 'gr', kind: 'categories', form: 'grouped', label: L, unit: null, x: ['A', 'B'], values: [1, 2], values2: [3, 4] };
    expect(renderToStaticMarkup(<ChartMore series={g} lang="en" />).match(/<rect /g)).toHaveLength(4);
    const d: Series = { id: 'db', kind: 'categories', form: 'dumbbell', label: L, unit: null, x: ['A'], from: [1], values: [3] };
    expect(renderToStaticMarkup(<ChartMore series={d} lang="en" />).match(/<circle /g)).toHaveLength(2);
  });
  it('rose: a street rose, each bearing drawn both ways, the main bearings in the accent and in the text', () => {
    const s: Series = { id: 'r', kind: 'categories', form: 'rose', label: L, unit: 'km', x: Array.from({ length: 18 }, (_, i) => i * 10), values: Array.from({ length: 18 }, (_, i) => (i === 11 ? 480 : i === 2 ? 325 : 40)) };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html.match(/<path d="[^"]*" class="bar( accent)?"/g)).toHaveLength(36);
    expect(html.match(/class="bar accent"/g)).toHaveLength(4);
    expect(html).toMatch(/aria-label="[^:"]+: 110° 480 km, 20° 325 km/);
  });
  it('treemap: the tiles fill the box, each area its share, the names where they fit', () => {
    const r = squarify([50, 25, 15, 10], 300, 180);
    const area = r.map(([, , w, h]) => w * h);
    expect(area.reduce((a, b) => a + b, 0)).toBeCloseTo(300 * 180, 6);
    expect(area[0] / area[1]).toBeCloseTo(2, 6);
    for (const [x, y, w, h] of r) { expect(x + w).toBeLessThanOrEqual(300 + 1e-9); expect(y + h).toBeLessThanOrEqual(180 + 1e-9); }
    const s: Series = { id: 't', kind: 'categories', form: 'treemap', label: L, unit: null, x: ['Gleditsia triacanthos', 'Platanus x acerifolia', '+434'], values: [15051, 8350, 33463] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html.match(/<rect /g)).toHaveLength(3);
    expect(html.match(/class="bar accent"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-label="[^"]*honeylocust 15,051 \(26%\)/);
    // The rest named in words and laid last, quiet.
    expect(html).toMatch(/aria-label="[^"]*other 434 species 33,463 \(59%\)"/);
    expect(html.indexOf('other 434 species:')).toBeGreaterThan(html.indexOf('London planetree:'));
  });
  // Unreadable at 1080p (tiny labels, the cyan block unnamed, "Platanus x" cut, the rest first).
  const species: Series = { id: 'species_top', kind: 'categories', form: 'treemap', label: { ro: 'Speciile copacilor', en: 'Tree species' }, unit: null,
    x: ['Gleditsia triacanthos var. inermis', 'Pyrus calleryana', 'Ginkgo biloba', 'Platanus x acerifolia', 'Tilia cordata', 'Zelkova serrata', 'Quercus palustris', '+434'],
    values: [12000, 8800, 6900, 6200, 5300, 4100, 3200, 33463], common: ['Honeylocust', 'Callery pear', 'Ginkgo', 'London planetree', 'Littleleaf linden', 'Japanese zelkova', 'Pin oak', null],
    note: { ro: 'NYC Parks Forestry, 98685 de copaci; +N = celelalte specii', en: 'NYC Parks Forestry, 98685 trees; +N = the other species' } };
  it('the species: where the five names cannot fit their tiles, the top five and the rest as bars, the rest last and quiet', () => {
    const html = renderToStaticMarkup(<ChartMore series={species} lang="en" minFont={10.5} />);
    const names = [...html.matchAll(/<text[^>]*class="chart-text (?:strong|muted)"[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]).filter((t) => !t.endsWith('%'));
    expect(names).toEqual(['Honeylocust', 'Callery pear', 'Ginkgo', 'London planetree', 'Littleleaf linden', 'other 434 species']);
    expect(html).toContain('>15%</text>');
    // Every label at the least size or more; the rest bar the faintest.
    for (const m of html.matchAll(/font-size:([\d.]+)/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(10.5);
    expect(html).toMatch(/class="chart-text muted"[^>]*>other 434 species/);
    expect(html).toContain('opacity="0.25"');
    // The caption's count grouped, the old key gone.
    expect(html).toContain('NYC Parks Forestry, 98,685 trees</small>');
  });
  it('the species in Romanian: the common names, "alte 434 de specii", "98.685 de copaci"', () => {
    const html = renderToStaticMarkup(<ChartMore series={species} lang="ro" minFont={10.5} />);
    expect(html).toContain('>glădiță fără spini</text>');
    expect(html).toContain('>platan</text>');
    expect(html).toContain('>alte 434 de specii</text>');
    expect(html).toContain('NYC Parks Forestry, 98.685 de copaci</small>');
  });
  it('a treemap whose five names fit stays a treemap, each named tile with its share', () => {
    const big: Series = { ...species, x: ['Platanus x acerifolia', 'Ginkgo biloba', '+3'], values: [50, 30, 20], common: ['London planetree', 'Ginkgo', null] };
    const html = renderToStaticMarkup(<ChartMore series={big} lang="en" minFont={9} />);
    expect(html.match(/<rect /g)).toHaveLength(3);
    expect(html).toContain('>London planetree</text>');
    expect(html).toContain('>50%</text>');
  });
  it('multiples: one small chart per unit on the common scale, each last value written', () => {
    const s: Series = { id: 'm', kind: 'years', form: 'multiples', label: L, unit: 'ha', x: [1975, 2000, 2020], values: [0, 0, 0], max: 3539, units: [{ name: 'Someseni', values: [1000, 2000, 3539] }, { name: 'Manastur', values: [900, 1200, 1300] }] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html.match(/class="area( accent)?"/g)).toHaveLength(2);
    expect(html).toMatch(/aria-label="[^"]*Someseni 3,539 ha, Manastur 1,300 ha/);
  });
  it('every form is one tab stop with the keys said', () => {
    for (const form of ['radial', 'rose', 'treemap', 'cumulative', 'grid', 'dumbbell'] as const) {
      const html = renderToStaticMarkup(<ChartMore series={{ id: 'f', kind: 'categories', form, label: { en: 'F', ro: 'F' }, x: ['a', 'b'], values: [1, 2], from: [0, 1], values2: [2, 1] }} lang="en" />);
      expect(html).toContain('tabindex="0"');
      expect(html).toContain('The arrow keys step through the values');
    }
  });
  it('stock: the trees on 1 January as a cumulative step line, its two largest rises named, the drop kept, growing to its cursor', () => {
    const s: Series = { id: 'mapped_by_year', kind: 'years', form: 'stock', label: { ro: 'Copaci', en: 'Trees' }, x: [2015, 2016, 2017, 2018, 2019, 2022, 2023], values: [40, 60, 1289, 1270, 1500, 2600, 4850] };
    const full = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(full).toContain('>+2,250 (2023)</text>');
    expect(full).toContain('+1,229 (2017)');
    // The drop of 2018 is a step down in the line, not smoothed away.
    const line = /class="line"/.test(full) ? full.match(/<path d="([^"]+)" class="line"/)![1] : '';
    const ys = [...line.matchAll(/V([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys[2]).toBeGreaterThan(ys[1]);
    expect(full).not.toContain('class="cursor"');
    // The text and the table carry every year.
    expect(full).toContain('aria-label="Trees: 2015 40, 2016 60, 2017 1,289, 2018 1,270');
    expect(full.match(/<tr>/g)).toHaveLength(8);
    expect(full).toContain('-19');
    // Grown halfway: the cursor drawn, the climax not yet named.
    const half = renderToStaticMarkup(<ChartMore series={{ ...s, cursor: 3.5 }} lang="en" />);
    expect(half).toContain('class="cursor"');
    expect(half).toContain('+1,229 (2017)');
    expect(half).not.toContain('>+2,250 (2023)</text>');
    expect(half).toContain('2018: 1,270');
  });
});

describe('the stock\'s day', () => {
  it('the count at the cursor says "1 Jan" (RO "1 ian."), never a bare year beside today\'s number', () => {
    const s: Series = { id: 'mapped_by_year', kind: 'years', form: 'stock', label: { ro: 'Copaci', en: 'Trees' }, x: [2025, 2026], values: [5000, 5541] };
    expect(renderToStaticMarkup(<ChartMore series={s} lang="en" />)).toContain('>1 Jan 2026: 5,541</text>');
    expect(renderToStaticMarkup(<ChartMore series={s} lang="ro" />)).toMatch(/>1 ian\. 2026: 5[ \u00a0\u202f]541<\/text>/);   // RO thousands with a space
  });
});

describe('a stock counted on 1 January names the year the rise happened', () => {
  it('the rise to the point of 2015 is "in 2014", and the others the same way', () => {
    const s: Series = { id: 'b', kind: 'years', form: 'stock', risesDuring: true, label: { ro: 'Cladiri', en: 'Buildings' }, x: [2013, 2014, 2015, 2016], values: [1305, 3559, 20139, 23877] };
    const html = renderToStaticMarkup(<ChartMore series={s} lang="en" />);
    expect(html).toContain('+16,580 in 2014');
    expect(html).not.toContain('(2015)');
  });
  it('the printed values of a grouped chart are whole numbers, as the cues say them', () => {
    const g: Series = { id: 'gr', kind: 'categories', form: 'grouped', showValues: true, label: { ro: 'A', en: 'A' }, unit: 'lei', x: ['2025'], values: [643.9], values2: [56.3] };
    const html = renderToStaticMarkup(<ChartMore series={g} lang="en" />);
    expect(html).toContain('>644 lei<');
    expect(html).toContain('>56 lei<');
    expect(html).not.toContain('>643.9');
  });
});

describe('grouped bars, direct labels and growth', () => {
  const g: Series = { id: 'gr', kind: 'categories', form: 'grouped', showValues: true, directLabels: true, keys: { a: { ro: 'Cluj-Napoca', en: 'Cluj-Napoca' }, b: { ro: 'Florești', en: 'Florești' } }, label: { ro: 'A', en: 'A' }, unit: 'lei', x: ['2024', '2025'], values: [680, 644], values2: [462, 56] };
  it('names the series on the first row and draws no key under the chart', () => {
    const html = renderToStaticMarkup(<ChartMore series={g} lang="en" />);
    expect(html).toContain('Cluj-Napoca 680 lei');
    expect(html).toContain('Florești 462 lei');
    expect(html).not.toContain('Florești</text>');
  });
  it('grows from zero: the bars at a share of their length, the values hidden until whole', () => {
    const half = renderToStaticMarkup(<ChartMore series={{ ...g, grow: 0.5 }} lang="en" />);
    const full = renderToStaticMarkup(<ChartMore series={g} lang="en" />);
    expect(half).not.toContain('680 lei<');
    expect(full).toContain('680 lei');
    const w = (h: string) => Number(/class="bar accent"[^>]*>|<rect x="[\d.]+" y="2" width="([\d.]+)"/.exec(h)?.[1] ?? NaN);
    expect(w(half)).toBeLessThan(w(full));
  });
});

describe('a stock\'s date convention', () => {
  it('says "End of 2025" and "July 2026" over the plot, the same as the dek and the cue, not "1 Jan"', () => {
    const s: Series = { id: 'g', kind: 'years', form: 'stock', label: { ro: 'V', en: 'Green' }, x: [2024, 2025, 2026], values: [10, 20, 30], stockLabel: { other: { ro: 'Sfârșitul lui {year}', en: 'End of {year}' }, last: { ro: 'Iulie {year}', en: 'July {year}' } } };
    expect(renderToStaticMarkup(<ChartMore series={s} lang="en" />)).toContain('July 2026: 30');
    expect(renderToStaticMarkup(<ChartMore series={{ ...s, cursor: 1 }} lang="en" />)).toContain('End of 2025: 20');
    expect(renderToStaticMarkup(<ChartMore series={s} lang="en" />)).not.toContain('1 Jan');
  });
});

// M1b: the dot plot, the travel-time curves and the circle of events.
const HL = { ro: 'Magnitudini', en: 'Magnitudes' };
const dot = (agency: string, type: string, value: number, kind: 'final' | 'initial' | 'alert', status: 'V' | 'P', range: [number, number] | null = null) => ({ agency, type, value, kind, status, range, label: { ro: `${agency}, ${type}`, en: `${agency}, ${type}` } });
describe('hazard chart forms', () => {
  const dots: Series = { id: 'magnitudes', kind: 'categories', form: 'dots', label: HL, x: ['a'], values: [5.3], dots: [dot('USGS', 'Mww', 5.3, 'final', 'V'), dot('INFP', 'ML', 5.7, 'final', 'V'), dot('INFP', 'Mw', 5.8, 'initial', 'P', [5.4, 6.1]), dot('Android', 'alert', 6.5, 'alert', 'P')] };
  it('dots: one dot per estimate, band names, direct labels, press-only hollow and marked, a whisker for the range', () => {
    const html = renderToStaticMarkup(<ChartMore series={dots} lang="en" />);
    // 4 dots + 2 hollow among them: circles are 4 in the plot
    expect(html.match(/<circle /g)).toHaveLength(4);
    expect(html.match(/class="ring2?"/g)).toHaveLength(2);
    expect(html).toContain('Final values'); expect(html).toContain('Initial estimates'); expect(html).toContain('Automatic phone alerts');
    expect(html).toContain('>USGS, Mww<'); expect(html).toContain('>5.3<');
    expect(html).toContain('>5.8<'); expect(html).toContain('>reported<');
    expect(html.match(/class="whisker"/g)).toHaveLength(3);
    // the alternative table: a header and one row per dot, the range in its own cell
    expect(html).toContain('<table class="visually-hidden">');
    expect(html.match(/<tbody>[\s\S]*<\/tbody>/)![0].match(/<tr>/g)).toHaveLength(4);
    expect(html).toContain('5.4-6.1');
  });
  it('dots: RO writes the decimal comma, the axis runs 5.0 to 7.0 every half', () => {
    const html = renderToStaticMarkup(<ChartMore series={dots} lang="ro" />);
    expect(html).toContain('>5,3<');
    expect(html.match(/class="chart-text muted"[^>]*>[5-7],[05]</g)).toHaveLength(5);
    expect(html).toContain('Valori finale');
  });
  it('dots: no label starts below 0 or runs past the card, at the default and at a clip font', () => {
    for (const mf of [undefined, 10]) for (const lang of ['en', 'ro'] as const) {
      const html = renderToStaticMarkup(<ChartMore series={dots} lang={lang} minFont={mf} />);
      const vb = Number(html.match(/viewBox="0 0 ([\d.]+)/)![1]);
      const fsz = Math.max(10, mf ?? 10);
      for (const m of html.matchAll(/<text x="([-\d.]+)"[^>]*>([^<]*)<\/text>/g)) {
        const x = Number(m[1]), anchor = m[0].includes('text-anchor="middle"');
        expect(anchor ? x - (m[2].length * fsz * 0.6) / 2 : x).toBeGreaterThanOrEqual(0);
        if (!anchor) expect(x + m[2].length * fsz * 0.6).toBeLessThanOrEqual(vb + 1);
      }
    }
  });
  const tt: Series = { id: 'traveltime', kind: 'categories', form: 'traveltime', label: { ro: 'Unda P', en: 'P wave' }, label2: { ro: 'Unda S', en: 'S wave' }, unit: 's', x: [0, 150, 300, 450], values: [0, 22, 42, 62], values2: [0, 39, 74, 108],
    points: [{ id: 'bv', name: { ro: 'Brașov', en: 'Brasov' }, km: 110, p: 16, s: 31 }, { id: 'b', name: { ro: 'București', en: 'Bucharest' }, km: 150, p: 22, s: 42.4 }], note: { ro: 'Model: iasp91', en: 'Model: iasp91' } };
  it('traveltime: two curves, a pair of marks and the S minus P seconds per city, the note always shown', () => {
    const html = renderToStaticMarkup(<ChartMore series={tt} lang="en" />);
    expect(html.match(/class="wave-[ps]"/g)).toHaveLength(2);
    expect(html.match(/class="dot-[ps]"/g)).toHaveLength(4);
    expect(html).toContain('>15 s<'); expect(html).toContain('>20 s<');
    expect(html).toContain('Model: iasp91');
    expect(html).toContain('>Bucharest<');
    expect(html).toContain('class="chart-text p strong"'); expect(html).toContain('class="chart-text s strong"');
    expect(html).not.toContain('ring-p');
    // table: P, S and S minus P (rounded)
    expect(html).toContain('<th scope="row">Bucharest</th><td>150</td><td>22</td><td>42.4</td><td>20</td>');
  });
  it('traveltime: a cursor draws the time line and the fronts on it', () => {
    const html = renderToStaticMarkup(<ChartMore series={{ ...tt, cursor: 30 }} lang="en" />);
    expect(html).toContain('ring-p'); expect(html).toContain('ring-s'); expect(html).toContain('>30 s<');
  });
  const ev: [number, number, number, number, string][] = [[26.3, 45.7, 90, 7.4, '1977-03-04'], [26.6, 45.8, 130, 6.9, '1986-08-30'], [26.5, 45.6, 85, 4.4, '2005-01-01'], [26.6, 45.8, 130, 5.3, '2026-11-18']];
  const rt: Series = { id: 'vrancea50', kind: 'categories', form: 'radialTime', label: { ro: 'Vrancea, 50 de ani', en: 'Vrancea, 50 years' }, x: [], values: [], events: ev, span: [1976, 2026.88], latest: '2026-11-18', threshold: 5.3 } as Series;
  afterEach(() => vi.unstubAllGlobals());
  it('radialTime: one dot per event, the ones at or above the threshold in the accent, the count in the center, the key from the area law', () => {
    const html = renderToStaticMarkup(<ChartMore series={rt} lang="en" />);
    // The map's colors: the earlier events in the magnitude red, the latest alone in the "today" color, no accent
    expect((html.match(/class="dot-mag"/g) ?? []).length + (html.match(/class="dot-today"/g) ?? []).length + (html.match(/class="dot-sec dim"/g) ?? []).length).toBe(4);
    // each colored dot has its core and two halo discs; the grey ones none
    expect(html.match(/class="halo dot-(mag|today)"/g)).toHaveLength(2 * ((html.match(/class="dot-mag"/g) ?? []).length + 1));
    expect(html.match(/class="dot-today"/g)).toHaveLength(1);
    expect(html).not.toContain('class="bar accent"');
    // in a clip, at a year of the map's sweep: the events up to it, never the latest, and a hand
    const early = renderToStaticMarkup(<ChartMore series={{ ...rt, cursor: 1900 }} lang="en" />);
    expect(early).not.toContain('class="dot-mag"'); expect(early).not.toContain('class="dot-today"'); expect(early).toContain('class="cursor"');
    const late = renderToStaticMarkup(<ChartMore series={{ ...rt, cursor: 2100 }} lang="en" />);
    expect(late).not.toContain('class="dot-today"'); expect((late.match(/class="dot-mag"/g) ?? []).length).toBe((html.match(/class="dot-mag"/g) ?? []).length);
    // the count is of the earlier ones; last night's is counted on its own line and named outside the circle, the others dimmed
    expect(html).toContain('>2<'); expect(html).toContain('M ≥ 5.3'); expect(html).toContain('+1 last night'); expect(html).toContain('class="leader-today"'); expect(html).toContain('<g opacity="0.6">');
    expect(early).toContain('<g opacity="1">'); expect(early).not.toContain('+1 last night');
    expect(html).toContain('Area = magnitude'); expect(html).toContain('Radius = depth ('); expect(html).toContain('toward the center = shallower');
    expect(html).toContain('>1980<'); expect(html).toContain('>2020<');
    expect(html.match(/class="pulse today"/g)).toHaveLength(1);
    // the highlight's border round last night's dot (the same ring stands round the flame on the map)
    expect(html.match(/class="ring-today"/g)).toHaveLength(1); expect(early).not.toContain('class="ring-today"');
    // a span rounded just under the latest event's day still holds that event
    const tight = renderToStaticMarkup(<ChartMore series={{ ...rt, span: [rt.span![0], Math.floor(yearFraction(rt.latest!) * 1000) / 1000] }} lang="en" />);
    expect(tight).toContain('class="ring-today"'); expect(tight).toContain('+1 last night');
    // the table lists the events at or above the threshold, oldest first
    expect(html.match(/<tbody>[\s\S]*<\/tbody>/)![0].match(/<tr>/g)).toHaveLength(3);
  });
  it('radialTime: the area law and the pulse phase from the clip', () => {
    expect(magRadius(5, 1) / magRadius(4, 1)).toBeCloseTo(Math.pow(10, 0.25), 6);
    expect((magRadius(5, 1) / magRadius(4, 1)) ** 2).toBeCloseTo(3.1623, 3);
    const a = renderToStaticMarkup(<ChartMore series={{ ...rt, pulse: 0.5 }} lang="en" />);
    const b = renderToStaticMarkup(<ChartMore series={{ ...rt, pulse: 0.5 }} lang="en" />);
    expect(a).toBe(b);
    expect(a).toMatch(/class="pulse today" opacity="0.45"/);
    expect(a).not.toContain('data-still');
  });
  it('radialTime: under reduced motion the ring is still (no phase, no opacity change)', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    const html = renderToStaticMarkup(<ChartMore series={rt} lang="en" />);
    expect(html).toContain('data-still="true"');
    expect(html).not.toMatch(/class="pulse" opacity/);
  });
  it('a11y: every hazard chart is one named image with a captioned table (header cells scoped), no em or en dash', () => {
    for (const series of [dots, tt, rt]) for (const lang of ['en', 'ro'] as const) {
      const html = renderToStaticMarkup(<ChartMore series={series} lang={lang} />);
      expect(html).toMatch(/<svg [^>]*role="img" aria-label="[^"]{20,}"/);
      expect(html).toMatch(/<table class="visually-hidden"><caption>[^<]+<\/caption><thead><tr><th scope="col">/);
      expect(html).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('hazard seismograms, form traces', () => {
  const wig = (amp: number) => Array.from({ length: 2601 }, (_, i) => Math.round(Math.sin(i / 3) * amp * Math.min(1, i / 400) * 1000) / 1000);
  const tr = (station: string, ro: string, en: string, km: number, p: number, s: number, peak: number) => ({ station, name: { ro, en }, km, dt: 0.05, t0: -10, samples: wig(1), p, s, peak_counts: peak });
  const series: Series = { id: 'seismograms', kind: 'categories', form: 'traces', label: { ro: 'Ce au înregistrat stațiile seismice', en: 'What the seismic stations recorded' }, unit: 's', x: [], values: [],
    traces: [tr('BUC1', 'București', 'Bucharest', 152.5, 26.7, 47.4, 606104), tr('VRI', 'Vrancea', 'Vrancea', 29.2, 18, 31.9, 1967182)],
    note: { ro: 'Fiecare trasă este scalată la propriul maxim', en: 'Each trace is scaled to its own peak, so amplitudes are not comparable between stations.' } } as Series;
  it('stacks the nearest on top, labels "name km", draws one wiggle and one P and S tick per station', () => {
    const html = renderToStaticMarkup(<ChartMore series={series} lang="en" />);
    expect(html.match(/class="trace"/g)).toHaveLength(2);
    expect(html.match(/class="tick-p"/g)).toHaveLength(2); expect(html.match(/class="tick-s"/g)).toHaveLength(2);
    expect(html.indexOf('>VRI station, Vrancea, 29 km<')).toBeGreaterThan(0);
    expect(html.indexOf('>VRI station, Vrancea, 29 km<')).toBeLessThan(html.indexOf('>BUC1 station, Bucharest, 153 km<'));
    expect(renderToStaticMarkup(<ChartMore series={series} lang="ro" />)).toContain('>stația BUC1, București, 153 km<');
    expect(html).not.toContain('(model)'); expect(html.match(/class="chart-text s strong"[^>]*>S</g)).toHaveLength(2); expect(html.match(/class="chart-text p strong"[^>]*>P</g)).toHaveLength(2);
    expect(html).toContain('amplitudes are not comparable');
  });
  it('the wiggle is drawn from an envelope that keeps the peaks and stays small', () => {
    const e = envelope(wig(1), 280);
    expect(e.length).toBeLessThanOrEqual(560);
    expect(Math.max(...e.map((x) => x[1]))).toBe(Math.max(...wig(1)));
    expect(Math.min(...e.map((x) => x[1]))).toBe(Math.min(...wig(1)));
    expect(e.every((x, i) => i === 0 || x[0] >= e[i - 1][0])).toBe(true);
    expect(envelope([0, 1, 0], 280)).toHaveLength(3);
  });
  it('a cursor draws one time line with its seconds, deterministic; none: no label', () => {
    const a = renderToStaticMarkup(<ChartMore series={{ ...series, cursor: 40 }} lang="en" />);
    expect(a).toBe(renderToStaticMarkup(<ChartMore series={{ ...series, cursor: 40 }} lang="en" />));
    // the cursor's label is the elapsed time, small and muted: "+40 s"
    expect(a).toContain('>+40 s<');
    expect(renderToStaticMarkup(<ChartMore series={series} lang="en" />)).not.toContain('>+40 s<');
  });
  it('table: station, distance, P, S, S minus P, true peak; decimal comma in Romanian', () => {
    const en = renderToStaticMarkup(<ChartMore series={series} lang="en" />);
    expect(en).toContain('<th scope="row">Vrancea (VRI)</th><td>29.2</td><td>18</td><td>31.9</td><td>14</td><td>1,967,182</td>');
    const ro = renderToStaticMarkup(<ChartMore series={series} lang="ro" />);
    expect(ro).toContain('<th scope="row">București (BUC1)</th><td>152,5</td><td>26,7</td><td>47,4</td><td>21</td>');
    expect(ro).toContain('>Distanță (km)<'); expect(ro).toContain('>stația BUC1, București, 153 km<');
  });
  it('a11y: one named image listing every station, captioned table, no em or en dash, both languages', () => {
    for (const lang of ['en', 'ro'] as const) {
      const html = renderToStaticMarkup(<ChartMore series={series} lang={lang} />);
      expect(html).toMatch(/<svg [^>]*role="img" aria-label="[^"]*Vrancea 29 km, P 18 s, S 31[.,]9 s[^"]*(București|Bucharest)/);
      expect(html).toMatch(/<table class="visually-hidden"><caption>[^<]+<\/caption><thead><tr><th scope="col">/);
      expect(html).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it('without traces it still renders (empty chart, no crash)', () => {
    expect(() => renderToStaticMarkup(<ChartMore series={{ ...series, traces: [] }} lang="en" />)).not.toThrow();
  });
});
