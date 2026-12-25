// The clip's weight, one line on the ending: how many of the day's subject the map drew from and how much data the
// browser fetched for it, both counted, never estimated. A part that cannot be counted is left out (null over wrong);
// with none, no line.: no frame rate on the clip; the one the export measured was its offline render speed and read
// as "the app runs at 2 FPS" (`fpsPart` stays for a later live measure). Loaded only by the export and the Play
// preview.
import type { Manifest } from '@orizont3d/data/manifest';

export interface Weight {
  /** The day's subject counted in the place's manifest (subjectCount). */
  count?: SubjectCount | null;
  /** Bytes of data fetched (the Resource Timing sizes); null when any of them is hidden by the server. */
  bytes?: number | null;
}

export interface SubjectCount { n: number; noun: Record<'ro' | 'en', string> }

/** What a layer's count counts, for the layers a day is about (the manifest's count is the layer's features). A layer
 *  without a noun here (the terrain, a grid) gives no count: the line keeps the data alone. */
const NOUNS: Record<string, Record<'ro' | 'en', string>> = {
  trees: { ro: 'copaci', en: 'trees' },
  buildings: { ro: 'clădiri', en: 'buildings' },
  pois: { ro: 'locuri', en: 'places' },
  petitions: { ro: 'petiții', en: 'petitions' },
};

/** The day's subject: the story's main module's layer (its first), else the layer of its first chart, counted in the
 *  manifest; null when neither has a count and a noun. */
export function subjectCount(story: { modules: string[]; steps: { chart?: string }[] }, manifest: Manifest | null | undefined, layerOf: (module: string) => string | undefined): SubjectCount | null {
  const chart = story.steps.find((st) => st.chart)?.chart?.split('.')[0];
  for (const layer of [story.modules[0] ? layerOf(story.modules[0]) : undefined, chart]) {
    const n = layer ? manifest?.[layer]?.count : undefined;
    if (layer && NOUNS[layer] && typeof n === 'number' && n > 0) return { n, noun: NOUNS[layer] };
  }
  return null;
}

const group = (n: number, lang: 'ro' | 'en') => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ro' ? '.' : ',');
const decimal = (x: number, lang: 'ro' | 'en') => (lang === 'ro' ? x.toFixed(1).replace('.', ',') : x.toFixed(1));
/** Romanian puts "de" between a number and its noun from 20 on, unless the last two digits are 01-19 ("101 copaci",
 *  "5.881 de copaci"). */
const de = (n: number) => { const r = Math.round(n) % 100; return Math.round(n) >= 20 && (r === 0 || r >= 20); };

export function weightLine(w: Weight, lang: 'ro' | 'en'): string | null {
  const parts: string[] = [];
  if (w.count) parts.push(`${group(w.count.n, lang)} ${lang === 'ro' && de(w.count.n) ? 'de ' : ''}${w.count.noun[lang]}`);
  if (w.bytes) parts.push(w.bytes >= 1e6 ? `${decimal(w.bytes / 1e6, lang)} MB${lang === 'ro' ? ' date' : ' of data'}` : `${group(w.bytes / 1e3, lang)} KB${lang === 'ro' ? ' date' : ' of data'}`);
  return parts.length ? parts.join(' · ') : null;
}

/** A frame rate as a line part. Unused on the clip (see the header): kept for a measure taken live, not at export. */
export function fpsPart(fps: number, lang: 'ro' | 'en', size?: [number, number]): string {
  return `${Math.round(fps)} FPS ${lang === 'ro' ? 'pe laptop' : 'on a laptop'}${size ? ` (${size[0]} x ${size[1]})` : ''}`;
}

/** The data fetched so far: the decoded sizes of the data files and tiles in the Resource Timing list. Null when a
 *  cross-origin server hides a size (no Timing-Allow-Origin): a sum without it would be too small. */
export function dataBytes(entries: { name: string; encodedBodySize: number; transferSize: number }[]): number | null {
  const data = entries.filter((e) => /\/data\/|\.pmtiles|\.pbf|\/tiles?\//.test(e.name));
  if (!data.length) return null;
  if (data.some((e) => e.encodedBodySize === 0 && e.transferSize === 0)) return null;
  return data.reduce((a, e) => a + e.encodedBodySize, 0);
}
