import { dataUrl } from '@orizont3d/data/data';

type Sources = Record<string, { url?: string; absent?: string } | undefined>;
const BAND = 'od-dev-data-missing';
/** Never on a render page (an export, a cut, a still, a check) or while exporting: the export runs on the dev
 *  server, and a band in a frame would be in the video. */
const RENDER = ['export', 'cut', 'verify', 'glcensus', 'p'];
export function bandAllowed(search: string, exportingNow = false): boolean {
  if (exportingNow) return false;
  const q = new URLSearchParams(search);
  return !RENDER.some((k) => q.has(k));
}

/** The local sources of a place the server does not serve (status not ok), with their urls. */
export async function missingSources(sources: Sources, head: (url: string) => Promise<boolean> = headOk): Promise<{ source: string; url: string }[]> {
  const local = Object.entries(sources).filter(([, s]) => typeof s?.url === 'string' && !/^https?:/.test(s.url) && !s.absent) as [string, { url: string }][];
  const ok = await Promise.all(local.map(([, s]) => head(dataUrl(s.url))));
  return local.filter((_, i) => !ok[i]).map(([source, s]) => ({ source, url: s.url }));
}

async function headOk(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    // the dev server answers a missing file with the app's own page: that is not the file
    return r.ok && !(r.headers.get('content-type') ?? '').startsWith('text/html');
  } catch { return false; }
}

/** `needed`: the sources the view uses now (the active modules' `requires`); the rest of place.json is check-data's. */
export async function checkPlaceSources(place: { id?: string; sources: Sources }, needed: string[], search = location.search, exportingNow = false): Promise<void> {
  if (!bandAllowed(search, exportingNow)) { document.getElementById(BAND)?.remove(); return; }
  const want = new Set(needed);
  const missing = await missingSources(Object.fromEntries(Object.entries(place.sources).filter(([k]) => want.has(k))));
  document.getElementById(BAND)?.remove();
  if (!missing.length) return;
  const list = missing.map((m) => `${m.source} (${m.url})`).join(', ');
  console.error(`check-data: ${missing.length} source(s) of ${place.id} missing from the data folder: ${list}`);
  const band = document.createElement('div');
  band.id = BAND; band.setAttribute('role', 'alert');
  band.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#b00020;color:#fff;font:13px/1.4 monospace;padding:6px 10px;max-height:30vh;overflow:auto';
  band.textContent = `DEV: ${missing.length} data file(s) missing for ${place.id}: ${list}`;
  document.body.appendChild(band);
}
