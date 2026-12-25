import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ChartMore from './ChartMore';
import { colShown, skyIcon, tempInk, windTo, wrapNote } from './ChartMeteo';
import { svgOf } from './chart-image';
import type { Series } from '@orizont3d/data/manifest';

const col = (ro: string, en: string, date: string, over: Partial<NonNullable<Series['meteo']>['cols'][number]> = {}) => ({
  label: { ro, en }, date, tmax: -12.5, tmin: -18.4, code: 73, windDir: 315, windKmh: 112, precipPct: 100, band: [-16.2, -9.8] as [number, number], ...over,
});
const meteo = (n: 3 | 4): Series => ({
  id: 'forecast', kind: 'categories', form: 'meteo', label: { ro: 'Prognoza', en: 'Forecast' }, x: [], values: [],
  meteo: {
    cols: [
      col('acum', 'now', '29/11', { now: true, t: -12.5, tmax: null, tmin: null, code: 0, night: true, band: null }),
      col('miercuri', 'Wednesday', '30/11'),
      col('duminică', 'Sunday', '01/12', { code: 3, precipPct: null }),
      col('miercuri', 'Wednesday', '02/12', { tmax: 31.4, tmin: 18, code: 95, band: [27, 33.5] }),
    ].slice(0, n),
    bandNote: { ro: 'Bandă: intervalul celor 51 de rulări ale modelului de ansamblu (10-90%)', en: 'Band: range of 51 model runs (10-90%)' },
  },
});

/** Every text inside the view box (the char-width estimate 0.6 em of the other chart tests). */
function inside(html: string) {
  const [, , vw, vh] = html.match(/viewBox="([-\d.\s]+)"/)![1].split(/\s+/).map(Number);
  let count = 0;
  for (const m of html.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"([^>]*)>([^<]*)<\/text>/g)) {
    const x = Number(m[1]), y = Number(m[2]), fs = Number(m[3].match(/font-size:([\d.]+)/)?.[1] ?? 9);
    const w = m[4].replace(/&[a-z#0-9]+;/g, '_').length * fs * 0.6, mid = m[3].includes('text-anchor="middle"');
    const x0 = mid ? x - w / 2 : x, x1 = mid ? x + w / 2 : x + w;
    expect(x0, m[4]).toBeGreaterThanOrEqual(0); expect(x1, m[4]).toBeLessThanOrEqual(vw);
    expect(y - fs * 0.8, m[4]).toBeGreaterThanOrEqual(0); expect(y + fs * 0.25, m[4]).toBeLessThanOrEqual(vh);
    count++;
  }
  return { count, vw };
}
/** Each text inside its own column (no neighbour overlap). */
function inColumns(html: string, n: number, vw: number) {
  const colW = (vw - 16) / n;
  for (const m of html.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"([^>]*text-anchor="middle"[^>]*)>([^<]*)<\/text>/g)) {
    const x = Number(m[1]), fs = Number(m[3].match(/font-size:([\d.]+)/)?.[1] ?? 9), w = m[4].length * fs * 0.6;
    const k = Math.floor((x - 8) / colW);
    expect(x - w / 2, m[4]).toBeGreaterThanOrEqual(8 + k * colW - 0.5);
    expect(x + w / 2, m[4]).toBeLessThanOrEqual(8 + (k + 1) * colW + 0.5);
  }
}

describe('meteo: a day forecast in columns', () => {
  for (const n of [3, 4] as const) for (const lang of ['ro', 'en'] as const) {
    it(`${n} columns, ${lang}: long names and -12.5 stay inside the view box and their columns`, () => {
      const html = renderToStaticMarkup(<ChartMore series={meteo(n)} lang={lang} />);
      const { count, vw } = inside(html);
      expect(count).toBeGreaterThan(n * 4);
      inColumns(html, n, vw);
      expect(html).toContain('-13°'); expect(html).toContain('-18°');
      // the clip rasterises the same SVG
      expect(svgOf(meteo(n), lang)).toMatch(/^<svg[^>]*viewBox="0 0 420 /);
    });
  }
  it('text sizes keep >= 14.8 units (>= 18 px on the kit card)', () => {
    const html = renderToStaticMarkup(<ChartMore series={meteo(4)} lang="ro" />);
    for (const m of html.matchAll(/<text [^>]*font-size:([\d.]+)/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(14.8);
  });
  it('an aria-label naming each day', () => {
    const html = renderToStaticMarkup(<ChartMore series={meteo(4)} lang="ro" />);
    const label = html.match(/role="img" aria-label="([^"]*)"/)![1];
    for (const d of ['acum 29/11', 'miercuri 30/11', 'duminică 01/12', 'miercuri 02/12']) expect(label).toContain(d);
    expect(label).toContain('max -13°, min -18°'); expect(label).toContain('vânt 112 km/h din 315°'); expect(label).toContain('Bandă');
  });
  it('the WMO code to icon mapping', () => {
    expect(skyIcon(0)).toBe('sun'); expect(skyIcon(0, true)).toBe('moon');
    expect(skyIcon(1)).toBe('suncloud'); expect(skyIcon(2)).toBe('suncloud'); expect(skyIcon(3)).toBe('cloud');
    expect(skyIcon(45)).toBe('fog'); expect(skyIcon(48)).toBe('fog');
    for (const c of [51, 55, 61, 65, 66, 67, 80, 81, 82, 95, 96, 99]) expect(skyIcon(c)).toBe('rain');
    for (const c of [71, 73, 75, 77, 85, 86]) expect(skyIcon(c)).toBe('snow');
    expect(skyIcon(null)).toBeNull();
  });
  it('the wind arrow points where the wind blows to (from + 180)', () => {
    expect(windTo(0)).toBe(180); expect(windTo(90)).toBe(270); expect(windTo(315)).toBe(135); expect(windTo(200)).toBe(20);
    const html = renderToStaticMarkup(<ChartMore series={meteo(3)} lang="en" />);
    expect(html).toContain('rotate(135)');
  });
  it('cold to warm ink, 0 a cool neutral', () => {
    expect(tempInk(-12.5)).toBe('#2f6fc4'); expect(tempInk(-3)).toBe('#3d82d6'); expect(tempInk(0.4)).toBe('#5d7fa3');
    expect(tempInk(10)).toBe('#c27a1f'); expect(tempInk(31)).toBe('#cc3d2b'); expect(tempInk(null)).toBeNull();
  });
  it('grow: columns enter from the left, none hidden when absent', () => {
    expect(colShown(3, 4)).toBe(1);
    expect(colShown(0, 4, 0)).toBe(0); expect(colShown(0, 4, 0.1)).toBeGreaterThan(0); expect(colShown(1, 4, 0.1)).toBe(0);
    expect(colShown(3, 4, 1)).toBe(1);
    const half = renderToStaticMarkup(<ChartMore series={{ ...meteo(4), grow: 0.5 }} lang="en" />);
    expect(half).toContain('30/11'); expect(half.replace(/aria-label="[^"]*"/, '')).not.toContain('02/12');
  });
  it('a long band note wraps inside the width', () => {
    const lines = wrapNote('Bandă: intervalul celor 51 de rulări ale modelului de ansamblu (10-90%)');
    expect(lines.length).toBe(2);
  });
});
