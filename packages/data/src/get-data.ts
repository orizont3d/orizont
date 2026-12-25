// The data files on the launch path (the place's manifest, outline, neighbourhoods, landmarks, a story module's
// JSON) are asked with a time limit and their answer checked. A slow network used to leave a request open for ever
// and a 404 / an HTML fallback page was read as no data in silence; now each ends in null (the callers' "no data",
// unchanged) and a "data unavailable" line, in the console and in the notice over the map. Standard practice (fetch
// + AbortSignal.timeout + res.ok), not a heuristic of ours.

/** `background`: a file the visitor did not ask for (a layer's data): reported, never in the notice. */
export type DataFail = { url: string; reason: string; background?: boolean };
type Reporter = (fail: DataFail) => void;
const reporters = new Set<Reporter>();

/** Called on every failed data file (the app passes the notice over the map); returns the way to stop. */
export function onDataUnavailable(r: Reporter): () => void { reporters.add(r); return () => { reporters.delete(r); }; }

/** The line said for a failed file: `data unavailable: <url> (<reason>)`. */
export const dataUnavailable = ({ url, reason }: DataFail) => `data unavailable: ${url} (${reason})`;

type Mode = { optional: boolean; background: boolean };
function fail(url: string, reason: string, { optional, background }: Mode): null {
  const f: DataFail = background ? { url, reason, background } : { url, reason };
  if (optional) { console.warn(dataUnavailable(f)); return null; }
  console.error(dataUnavailable(f));
  reporters.forEach((r) => { try { r(f); } catch { /* a reporter never breaks the load */ } });
  return null;
}

export interface GetDataOptions {
  /** Default 20 s: a manifest is a few kB, a neighbourhood file a few MB on a slow phone network. */
  timeoutMs?: number;
  fetcher?: typeof fetch;
  /** A file the place may not have (subunits-stats.json): its absence goes to the console only, not to the notice. */
  optional?: boolean;
  /** A file of a layer, not of the page the visitor opened: said in the console and to the reporters with
   *  `background: true` (the app reports it and keeps the notice quiet). */
  background?: boolean;
}

/** The parsed JSON at `url`, or null (said, never silent) on a timeout, a network error, a status other than 2xx, an
 *  HTML page where data was asked (the dev server's and some hosts' fallback for a missing file) or a body that is not JSON. */
export async function getData<T = unknown>(url: string, { timeoutMs = 20000, fetcher = fetch, optional = false, background = false }: GetDataOptions = {}): Promise<T | null> {
  const mode: Mode = { optional, background };
  let res: Response;
  try {
    res = await fetcher(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    return fail(url, name === 'TimeoutError' || name === 'AbortError' ? `no answer in ${Math.round(timeoutMs / 1000)} s` : 'network error', mode);
  }
  if (!res.ok) return fail(url, String(res.status), mode);
  if ((res.headers.get('content-type') ?? '').startsWith('text/html')) return fail(url, `${res.status}, an HTML page`, mode);
  try { return (await res.json()) as T; } catch (e) {
    const name = (e as { name?: string })?.name;
    return fail(url, name === 'TimeoutError' || name === 'AbortError' ? `no answer in ${Math.round(timeoutMs / 1000)} s` : 'not JSON', mode);
  }
}
