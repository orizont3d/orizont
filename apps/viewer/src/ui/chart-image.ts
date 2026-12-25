// The steps' charts in the clip (a chart shown in the app is shown in the clip). The same
// components as the app (Chart, ChartMore) rendered to SVG markup, their stylesheet rules inlined with the theme's
// colours, rasterised once per chart (and per cursor position), then drawn inside the step card, under its text, the
// card's full width (never a panel over the map's centre); its title and source
// written on the canvas. Loaded with the exporter and the Play preview only.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import { Chart } from './Chart';
import ChartMore from './ChartMore';

/** The chart's own drawing (the app's components), as SVG markup. */
export function svgOf(series: Series, lang: Lang, minFont?: number, hour?: number): string {
  const more = !!series.form || series.kind === 'ordered' || series.kind === 'diverging' || series.kind === 'slope';
  const html = renderToStaticMarkup(more ? createElement(ChartMore, { series, lang, minFont }) : createElement(Chart, { series, lang, hour }));
  const m = html.match(/<svg[\s\S]*<\/svg>/);
  return m ? m[0] : '';
}

const v = (cs: CSSStyleDeclaration, k: string, d: string) => cs.getPropertyValue(k).trim() || d;

/** The chart as an image `width` px wide (its height from the SVG's own view box). `minPx`: the least label size in
 *  pixels of the image (14 px at 1080p), passed to the chart in its own units (its drawing is 300 wide). */
/** `vars`: the step's theme's tokens over the page's (a clip whose steps change theme prepares its charts once,
 *  at its start, on the first step's theme). */
/** `extraCss`: rules after the chart's own, e.g. a card's faces embedded as data URIs (a standalone SVG drawn as
 *  an image sees no page font). */
/** `hour`: the cursor of an hourly chart at that local hour (0-23.99). */
export async function chartImage(series: Series, lang: Lang, width: number, minPx = 0, vars?: Record<string, string | null>, hour?: number, extraCss = ''): Promise<ImageBitmap | null> {
  const svg = svgOf(series, lang, minPx > 0 ? Math.max(9, (minPx * 300) / width) : undefined, hour);
  const box = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
  if (!svg || !box || box.length !== 4) return null;
  const page = getComputedStyle(document.documentElement);
  const cs = vars ? { getPropertyValue: (k: string) => vars[k] ?? page.getPropertyValue(k) } as CSSStyleDeclaration : page;
  const accent = v(cs, '--accent-graphic', '#43d9cd'), accentText = v(cs, '--accent-primary', '#43d9cd');
  const muted = v(cs, '--text-muted', '#8aa0aa'), secondary = v(cs, '--text-secondary', '#9fd3d6'), primary = v(cs, '--text-primary', '#e6ffff');
  const mono = v(cs, '--font-mono', 'monospace'), ui = v(cs, '--font-ui', 'sans-serif');
  // the two wave inks: the theme's own (ui.wave-p, ui.wave-s), else the stylesheet's
  const light = document.documentElement.dataset.mode === 'light', waveP = v(cs, '--wave-p', light ? '#0b5fa5' : '#39a9ff'), waveS = v(cs, '--wave-s', light ? '#a64500' : '#ff6a00');
  // The rules of index.css's .chart block, with the theme's values (a standalone SVG has no stylesheet).
  const style = `<style>.area{fill:${accent};fill-opacity:.14}.line{fill:none;stroke:${accent};stroke-width:1.5;stroke-linejoin:round}.bar{fill:${muted};fill-opacity:.55}.bar.accent{fill:${accent};fill-opacity:1}.cursor{stroke:${primary};stroke-width:1;stroke-dasharray:2 2}.chart-text{font:500 9px ${mono};fill:${secondary}}.chart-text.muted{fill:${muted}}.chart-text.ui{font-family:${ui}}.chart-text.accent{fill:${accentText};font-weight:600}.chart-text.strong{fill:${primary};font-weight:600}.dot-old{fill:none;stroke:${muted};stroke-width:1.5}.dot-new{fill:${primary}}.dot-sec{fill:${secondary};fill-opacity:.7}.ring{fill:none;stroke:${accent};stroke-width:1.6}.ring2{fill:none;stroke:${secondary};stroke-width:1.4}.whisker{stroke:${secondary};stroke-width:1.2}.grid{stroke:${v(cs, '--border-strong', '#1f5a66')};stroke-width:.6}.pulse{fill:none;stroke:${accent};stroke-width:1.4}.dot-mag{fill:${v(cs, '--quake-chart', v(cs, '--quake-magnitude', primary))};fill-opacity:.55}.dot-today{fill:${v(cs, '--quake-chart-today', v(cs, '--quake-magnitude', accent))};fill-opacity:.8}.pulse.today{stroke:${v(cs, '--quake-chart-today', v(cs, '--quake-magnitude', accent))};stroke-opacity:0}.chart-text.today{fill:${v(cs, '--label-name', primary)};font-weight:500;filter:${v(cs, '--red-glow-faint', 'none')}}.chart-text{font-variant-numeric:tabular-nums;paint-order:stroke;stroke:${v(cs, '--label-stroke', 'none')};stroke-width:.7px;stroke-linejoin:round}.chart-text.plus{fill:${v(cs, '--label-detail', muted)};font-weight:400}.ring-today{fill:none;stroke:${v(cs, '--label-name', primary)};stroke-opacity:.7;stroke-width:.55;filter:${v(cs, '--red-glow-faint', 'none')}}.leader-today{stroke:${v(cs, '--label-name', primary)};stroke-opacity:.6;stroke-width:.6;filter:${v(cs, '--red-glow-faint', 'none')}}.dot-mag,.dot-today,.pulse.today,.wave-p,.wave-s,.tick-p,.tick-s,.ring-p,.ring-s,.dot-p,.dot-s,.chart-text.p,.chart-text.s,.bar.accent,.ring,.line,.chart-text.accent{filter:${v(cs, '--red-glow', 'none')}}.halo.dot-mag,.halo.dot-today{filter:none}.halo.dot-mag{fill-opacity:.08}.halo.dot-today{fill-opacity:.13}.dot-sec.dim{fill-opacity:.4}.wave-p{fill:none;stroke:${waveP};stroke-width:1.6;stroke-linejoin:round;stroke-dasharray:5 3}.wave-s{fill:none;stroke:${waveS};stroke-width:2.8;stroke-linejoin:round}.dot-p{fill:${waveP}}.dot-s{fill:${waveS}}.ring-p{fill:none;stroke:${waveP};stroke-width:1.6}.ring-s{fill:none;stroke:${waveS};stroke-width:1.6}.gap{stroke:${primary};stroke-width:1.4}.chart-text.p{fill:${waveP}}.chart-text.s{fill:${waveS}}.trace{fill:none;stroke:${primary};stroke-width:.7;stroke-linejoin:round}.tick-p{stroke:${waveP};stroke-width:1.4;stroke-dasharray:3 2}.tick-s{stroke:${waveS};stroke-width:1.4}.sight{fill:none;stroke:${primary};stroke-width:1.2;stroke-dasharray:4 2}${extraCss}</style>`;
  const height = Math.round((width * box[3]) / box[2]);
  const sized = svg.replace(/^<svg([^>]*)>/, (_, a: string) => `<svg${a.replace(/\swidth="[^"]*"|\sheight="[^"]*"/g, '')} width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${style}`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
  try { await img.decode(); return await createImageBitmap(img); } catch { return null; }
}
