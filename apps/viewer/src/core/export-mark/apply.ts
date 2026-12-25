// The mark put on each format. Every function takes the finished content and the mark and returns content that
// carries it; none touches the DOM, so each is tested with plain strings. Run `guardExport` first: these never
// refuse.
import { toSourcesTxt } from '../provenance-sheet';
import { creditLines, withCreditStrip, type Surface } from '../share-image';
import type { ExportMark } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ro = (m: ExportMark) => m.lang === 'ro';

/** SOURCES.txt for a folder next to the export: the credit line, the full list, the notices, plus the stamp. */
export function sourcesFile(mark: ExportMark): string {
  const head = mark.stamp ? `${mark.stamp.toUpperCase()}\n\n` : '';
  return head + toSourcesTxt(mark.sheet).replace(/\n$/, '') + (mark.sheet.rows.length ? '' : `\n${mark.creditLine}`) + '\n';
}

/** A sidecar file entry named after the export (`<base>-SOURCES.txt`), the shape export-selectie's `files` uses. */
export const sidecar = (base: string, mark: ExportMark) => ({ name: `${base}-${ro(mark) ? 'SURSE' : 'SOURCES'}.txt`, mime: 'text/plain;charset=utf-8', content: sourcesFile(mark) });

/** CSV: the data untouched, then the mark as comment lines under the last row ("# Sources: ..."). A reader that rejects
 *  comment lines passes `footer: false` and ships the sidecar instead; the file is never left without one of the two. */
export function markCsv(csv: string, mark: ExportMark, opts: { footer?: boolean; eol?: '\n' | '\r\n' } = {}): string {
  if (opts.footer === false) return csv;
  const eol = opts.eol ?? (csv.includes('\r\n') ? '\r\n' : '\n');
  const body = csv.endsWith('\n') ? csv : csv + eol;
  return body + mark.lines.map((l) => `# ${l.replace(/[\r\n]+/g, ' ')}`).join(eol) + eol;
}

/** GeoJSON (a string or an object): the mark goes in the foreign members `attribution` and `licenseMark` of the collection
 *  (RFC 7946 section 6.1) and in `metadata`, next to what export-selectie already writes. Returns a string. */
export function markGeoJson(geojson: string | Record<string, unknown>, mark: ExportMark, space?: number): string {
  const fc = (typeof geojson === 'string' ? JSON.parse(geojson) : { ...geojson }) as Record<string, unknown>;
  const meta = (fc.metadata && typeof fc.metadata === 'object' ? fc.metadata : {}) as Record<string, unknown>;
  const rows = mark.sheet.rows.filter((r) => r.visible).map((r) => ({ source: r.source, tier: r.tier, license: r.licence.spdx ?? r.licence.written, url: r.url, nonCommercial: r.nonCommercial }));
  fc.attribution = mark.creditLine;
  fc.licenseMark = mark.stamp;
  fc.metadata = { ...meta, attribution: mark.creditLine, licenseMark: mark.stamp, notices: mark.notices, sources: rows };
  return JSON.stringify(fc, null, space);
}

/** The mark of an embed: a visible paragraph under the iframe that a site owner pastes with it (a licence needs the credit
 *  next to the map, not only inside it). The text is escaped. */
export function embedCaption(mark: ExportMark): string {
  const text = [mark.creditLine, ...(mark.stamp ? [mark.stamp] : [])].join('. ');
  return `<p class="map-credit" style="font:12px/1.4 system-ui,sans-serif;margin:4px 0 0">${esc(text)}</p>`;
}
export const markEmbed = (snippet: string, mark: ExportMark): string => `${snippet}\n${embedCaption(mark)}`;

/** Plain text (a profile's txt, a README, a JSON-LD sidecar): the mark on top, two lines then a blank one. */
export function markText(text: string, mark: ExportMark): string {
  return `${mark.lines.join('\n')}\n\n${text}`;
}

/** A JSON document (a project, a catalog): a top-level `_sources` member; an array is wrapped. */
export function markJson(json: string | unknown, mark: ExportMark, space = 2): string {
  const v = typeof json === 'string' ? JSON.parse(json) : json;
  const out = Array.isArray(v) || v === null || typeof v !== 'object' ? { data: v } : { ...(v as object) };
  return JSON.stringify({ ...out, _sources: { attribution: mark.creditLine, licenseMark: mark.stamp, notices: mark.notices } }, null, space);
}

/** SVG (a profile chart): a `<desc>` for readers of the file and a visible line under the drawing (the viewBox grows by one
 *  row per line). An SVG without a viewBox gets the `<desc>` only. */
export function markSvg(svg: string, mark: ExportMark): string {
  const m = /<svg\b[^>]*>/.exec(svg);
  if (!m) return svg;
  const desc = `<desc>${esc(mark.lines.join(' | '))}</desc>`;
  const vb = /viewBox="([-\d.\s]+)"/.exec(m[0])?.[1].trim().split(/\s+/).map(Number);
  let open = m[0];
  let foot = '';
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) {
    const size = Math.max(8, Math.round(vb[2] / 60)), lead = size * 1.4;
    const lines = mark.lines.map((l) => (l.length > 140 ? `${l.slice(0, 137)}...` : l));
    const grow = lead * lines.length + size;
    open = open.replace(/viewBox="[^"]*"/, `viewBox="${vb[0]} ${vb[1]} ${vb[2]} ${vb[3] + grow}"`).replace(/\bheight="([\d.]+)"/, (_, h) => `height="${(Number(h) * (vb[3] + grow)) / vb[3]}"`);
    foot = `<rect x="${vb[0]}" y="${vb[1] + vb[3]}" width="${vb[2]}" height="${grow}" fill="#ffffff"/>` + lines.map((l, i) => `<text x="${vb[0] + size / 2}" y="${vb[1] + vb[3] + size + i * lead}" font-family="sans-serif" font-size="${size}" fill="#1d2329">${esc(l)}</text>`).join('');
  }
  return svg.replace(m[0], `${open}${desc}`).replace(/<\/svg>\s*$/, `${foot}</svg>`);
}

/** The lines for a footer or the "Sources" block, and the same as HTML for the browser's print dialog (core/report.ts,
 *  ui/Report.tsx). The service's print map takes `printSources`. */
export const pdfFooterLines = (mark: ExportMark): string[] => mark.lines;
export const pdfFooterHtml = (mark: ExportMark): string => `<footer class="export-mark" role="note">${mark.lines.map((l, i) => `<p${i === 0 ? '' : ' class="export-mark-note"'}>${esc(l)}</p>`).join('')}</footer>`;
/** The extra fields for the operations service's print / geoparquet request (the service writes them into the file; whether
 *  it reads these names is NOT verified, see the report). */
export const exportRequestMark = (mark: ExportMark) => ({ attribution: mark.creditLine, license_mark: mark.stamp, notices: mark.notices });

/** PNG: the surface with a strip under it that carries the credit line, the stamp and the notices (share-image's strip, so
 *  the picture has one look). `title` is the first line (place, app, link); null when the caller has no title. */
export function markPng(source: Surface, mark: ExportMark, make: (w: number, h: number) => Surface, title: string | null = null): Surface | null {
  return withCreditStrip(source, [...(title ? [title] : []), ...mark.lines], make);
}
export { creditLines };
